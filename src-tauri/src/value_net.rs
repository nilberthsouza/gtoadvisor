//! Poker value net (checkpoint v0.4): an ONNX network that approximates the counterfactual value of
//! every combo on a river spot. It is an approximation, not a solver and not GTO; callers must say so.
//! The feature layout mirrors `export/infer.py` of the poker-value-net repository (spec 1.0).

use std::path::{Path, PathBuf};

use ort::{session::Session, value::Tensor};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

pub const N_COMBOS: usize = 1326;
pub const N_FEATURES: usize = 52 + 6 + N_BET + 2 * N_COMBOS;
const N_BET: usize = 4;
const RANKS: &str = "23456789TJQKA";
const SUITS: &str = "cdhs";

/// River spot as the model spec defines it. Ranges are weights over the 1326 combos.
#[derive(Debug, Clone, Deserialize)]
pub struct ValueNetSpot {
    pub board: Vec<String>,
    pub pot: f64,
    pub stacks_effective: f64,
    pub bet_sizes: Vec<f64>,
    pub range_oop: Vec<f32>,
    pub range_ip: Vec<f32>,
}

/// Counterfactual values per combo, in fractions of the pot. Ignore combos with range weight 0.
#[derive(Debug, Clone, Serialize)]
pub struct ValueNetPrediction {
    pub cfv_oop: Vec<f32>,
    pub cfv_ip: Vec<f32>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ValueNetStatus {
    pub path: Option<String>,
    pub sha256: Option<String>,
    pub version: &'static str,
    pub street: &'static str,
    pub warning: &'static str,
}

#[derive(Debug)]
pub enum ValueNetError {
    Spot(String),
    Missing,
    Checksum { expected: String, found: String },
    Runtime(String),
}

impl std::fmt::Display for ValueNetError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Spot(m) => write!(f, "invalid spot: {m}"),
            Self::Missing => write!(f, "value net model not found"),
            Self::Checksum { expected, found } => {
                write!(
                    f,
                    "value net checksum mismatch (expected {expected}, found {found})"
                )
            }
            Self::Runtime(m) => write!(f, "value net runtime: {m}"),
        }
    }
}

impl std::error::Error for ValueNetError {}

fn runtime(e: impl std::fmt::Display) -> ValueNetError {
    ValueNetError::Runtime(e.to_string())
}

fn card_index(card: &str) -> Result<usize, ValueNetError> {
    let mut chars = card.chars();
    let (Some(r), Some(s), None) = (chars.next(), chars.next(), chars.next()) else {
        return Err(ValueNetError::Spot(format!("invalid card {card:?}")));
    };
    match (RANKS.find(r), SUITS.find(s)) {
        (Some(r), Some(s)) => Ok(r * 4 + s),
        _ => Err(ValueNetError::Spot(format!("invalid card {card:?}"))),
    }
}

/// One spot to the model input of length [`N_FEATURES`]. Mirrors `spot_to_features` in infer.py.
pub fn spot_to_features(spot: &ValueNetSpot) -> Result<Vec<f32>, ValueNetError> {
    if spot.board.len() != 5 {
        return Err(ValueNetError::Spot(
            "the model needs a 5-card board (river)".into(),
        ));
    }
    if spot.bet_sizes.len() > N_BET {
        return Err(ValueNetError::Spot(format!("at most {N_BET} bet sizes")));
    }
    if spot.range_oop.len() != N_COMBOS || spot.range_ip.len() != N_COMBOS {
        return Err(ValueNetError::Spot(format!(
            "a range has {N_COMBOS} weights"
        )));
    }
    if !(spot.pot.is_finite()
        && spot.pot > 0.0
        && spot.stacks_effective.is_finite()
        && spot.stacks_effective >= 0.0)
    {
        return Err(ValueNetError::Spot(
            "pot must be positive and stacks not negative".into(),
        ));
    }
    if spot
        .range_oop
        .iter()
        .chain(&spot.range_ip)
        .any(|w| !w.is_finite() || *w < 0.0)
    {
        return Err(ValueNetError::Spot(
            "range weights must be finite and not negative".into(),
        ));
    }

    let mut board = [0f32; 52];
    for card in &spot.board {
        let i = card_index(card)?;
        if board[i] == 1.0 {
            return Err(ValueNetError::Spot(format!("repeated card {card}")));
        }
        board[i] = 1.0;
    }
    let (pot, stack) = (spot.pot, spot.stacks_effective);
    let spr = stack / pot;
    let scalars = [
        (pot.ln() / 4.0) as f32,
        (stack.ln_1p() / 5.0) as f32,
        (spr.max(1e-3).ln() / 2.0) as f32,
        (1.0 / (1.0 + spr)) as f32,
        (spot.bet_sizes.len() as f64 / 4.0) as f32,
        (board.iter().sum::<f32>() / 5.0),
    ];
    let mut bets = [0f32; N_BET];
    for (slot, size) in bets.iter_mut().zip(&spot.bet_sizes) {
        *slot = *size as f32;
    }

    let mut x = Vec::with_capacity(N_FEATURES);
    x.extend_from_slice(&board);
    x.extend_from_slice(&scalars);
    x.extend_from_slice(&bets);
    x.extend_from_slice(&spot.range_oop);
    x.extend_from_slice(&spot.range_ip);
    debug_assert_eq!(x.len(), N_FEATURES);
    Ok(x)
}

pub fn sha256_file(path: &Path) -> std::io::Result<String> {
    let bytes = std::fs::read(path)?;
    Ok(Sha256::digest(bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect())
}

/// `GTOADVISOR_VALUE_NET` (path to model.onnx), else `value-net/model.onnx` in the bundled
/// resources, else the folder next to the sources (development).
pub fn find_model(resource_dir: Option<&Path>) -> Option<PathBuf> {
    if let Some(chosen) = std::env::var_os("GTOADVISOR_VALUE_NET") {
        return Some(PathBuf::from(chosen));
    }
    resource_dir
        .map(|dir| dir.join("value-net").join("model.onnx"))
        .into_iter()
        .chain([Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("value-net")
            .join("model.onnx")])
        .find(|p| p.is_file())
}

pub struct ValueNet {
    session: Session,
    _env: ort::environment::Environment,
}

impl ValueNet {
    /// Loads the model. When a `model.onnx.sha256` sits beside it, the file must match.
    pub fn load(path: &Path) -> Result<Self, ValueNetError> {
        if !path.is_file() {
            return Err(ValueNetError::Missing);
        }
        if let Ok(line) = std::fs::read_to_string(path.with_extension("onnx.sha256")) {
            let expected = line
                .split_whitespace()
                .next()
                .unwrap_or_default()
                .to_lowercase();
            let found = sha256_file(path).map_err(runtime)?;
            if expected != found {
                return Err(ValueNetError::Checksum { expected, found });
            }
        }
        let env = ort::init()
            .with_name("gtoadvisor-value-net")
            .build()
            .map_err(runtime)?;
        let session = Session::builder(&env)
            .map_err(runtime)?
            .commit_from_file(path)
            .map_err(runtime)?;
        Ok(Self { session, _env: env })
    }

    /// One spot at a time: the model builds (1326, 1326) tensors per spot (model card).
    pub fn predict(&mut self, spot: &ValueNetSpot) -> Result<ValueNetPrediction, ValueNetError> {
        let x = spot_to_features(spot)?;
        let input = Tensor::from_array(([1usize, N_FEATURES], x)).map_err(runtime)?;
        let outputs = self
            .session
            .run(ort::inputs!["features" => input])
            .map_err(runtime)?;
        let (shape, data) = outputs["cfv"]
            .try_extract_tensor::<f32>()
            .map_err(runtime)?;
        if shape.iter().copied().collect::<Vec<_>>() != [1, 2, N_COMBOS as i64] {
            return Err(ValueNetError::Runtime(format!(
                "unexpected output shape {shape:?}"
            )));
        }
        Ok(ValueNetPrediction {
            cfv_oop: data[..N_COMBOS].to_vec(),
            cfv_ip: data[N_COMBOS..2 * N_COMBOS].to_vec(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn combo_index(a: usize, b: usize) -> usize {
        let (hi, lo) = if a > b { (a, b) } else { (b, a) };
        hi * (hi - 1) / 2 + lo
    }

    fn spot() -> ValueNetSpot {
        let mut oop = vec![0f32; N_COMBOS];
        let mut ip = vec![0f32; N_COMBOS];
        // Ad Kd, Qc Qh for OOP; As Ks, Jc Jh for IP. None uses a board card.
        oop[combo_index(card_index("Ad").unwrap(), card_index("Kd").unwrap())] = 1.0;
        oop[combo_index(card_index("Qc").unwrap(), card_index("Qh").unwrap())] = 1.0;
        ip[combo_index(card_index("As").unwrap(), card_index("Ks").unwrap())] = 1.0;
        ip[combo_index(card_index("Jc").unwrap(), card_index("Jh").unwrap())] = 0.5;
        ValueNetSpot {
            board: ["2c", "7d", "9h", "Ts", "3d"].map(String::from).to_vec(),
            pot: 10.0,
            stacks_effective: 40.0,
            bet_sizes: vec![0.5, 1.0],
            range_oop: oop,
            range_ip: ip,
        }
    }

    #[test]
    fn card_indices_follow_rank_times_four_plus_suit() {
        assert_eq!(card_index("2c").unwrap(), 0);
        assert_eq!(card_index("As").unwrap(), 51);
        assert!(card_index("1c").is_err());
        assert!(card_index("Asd").is_err());
    }

    #[test]
    fn features_match_the_spec_layout() {
        let x = spot_to_features(&spot()).unwrap();
        assert_eq!(x.len(), 2714);
        assert_eq!(x[..52].iter().sum::<f32>(), 5.0);
        assert_eq!(x[card_index("7d").unwrap()], 1.0);
        let spr = 4.0f64;
        assert!((x[52] - (10f64.ln() / 4.0) as f32).abs() < 1e-6);
        assert!((x[54] - (spr.ln() / 2.0) as f32).abs() < 1e-6);
        assert!((x[55] - 0.2).abs() < 1e-6);
        assert!((x[56] - 0.5).abs() < 1e-6, "two of four bet sizes");
        assert!((x[57] - 1.0).abs() < 1e-6, "board cards / 5");
        assert_eq!(&x[58..62], &[0.5, 1.0, 0.0, 0.0]);
        assert_eq!(x[62..62 + N_COMBOS].iter().sum::<f32>(), 2.0);
        assert_eq!(x[62 + N_COMBOS..].iter().sum::<f32>(), 1.5);
    }

    #[test]
    fn bad_spots_are_rejected() {
        let mut s = spot();
        s.board.pop();
        assert!(spot_to_features(&s).is_err(), "turn board");
        let mut s = spot();
        s.board[1] = "2c".into();
        assert!(spot_to_features(&s).is_err(), "repeated card");
        let mut s = spot();
        s.bet_sizes = vec![0.3; 5];
        assert!(spot_to_features(&s).is_err(), "five bet sizes");
        let mut s = spot();
        s.range_ip.pop();
        assert!(spot_to_features(&s).is_err(), "short range");
        let mut s = spot();
        s.pot = 0.0;
        assert!(spot_to_features(&s).is_err(), "zero pot");
    }

    #[test]
    fn missing_model_is_reported() {
        assert!(matches!(
            ValueNet::load(Path::new("nope/model.onnx")),
            Err(ValueNetError::Missing)
        ));
    }

    #[test]
    fn a_tampered_model_is_refused() {
        let dir = tempfile::tempdir().unwrap();
        let model = dir.path().join("model.onnx");
        std::fs::write(&model, b"not a model").unwrap();
        std::fs::write(
            dir.path().join("model.onnx.sha256"),
            format!("{}  model.onnx", "0".repeat(64)),
        )
        .unwrap();
        assert!(matches!(
            ValueNet::load(&model),
            Err(ValueNetError::Checksum { .. })
        ));
    }

    /// Runs the bundled v0.4 model. Needs `value-net/model.onnx` (npm run valuenet:prepare), so it
    /// is skipped, loudly, where the weights are absent (they are not in git).
    #[test]
    fn the_bundled_model_predicts_sane_values() {
        let Some(path) = find_model(None) else {
            eprintln!("SKIPPED: value-net/model.onnx absent");
            return;
        };
        let mut net = ValueNet::load(&path).expect("load");
        let s = spot();
        let a = net.predict(&s).expect("predict");
        assert_eq!(a.cfv_oop.len(), N_COMBOS);
        assert_eq!(a.cfv_ip.len(), N_COMBOS);
        assert!(a.cfv_oop.iter().chain(&a.cfv_ip).all(|v| v.is_finite()));
        // Fractions of the pot: nothing in a live combo can be worth far more than the pot plus stack.
        for (i, w) in s.range_oop.iter().enumerate().filter(|(_, w)| **w > 0.0) {
            assert!(
                a.cfv_oop[i].abs() < 10.0,
                "combo {i} (w {w}) = {}",
                a.cfv_oop[i]
            );
        }
        let b = net.predict(&s).expect("second run");
        assert_eq!(a.cfv_oop, b.cfv_oop, "deterministic");
        // Nut flush draw-free board: AdKd (OOP, with a diamond flush? no) vs QQ: AK high is worth less than QQ pair.
        let aa = combo_index(card_index("Qc").unwrap(), card_index("Qh").unwrap());
        let ak = combo_index(card_index("Ad").unwrap(), card_index("Kd").unwrap());
        assert!(
            a.cfv_oop[aa] > a.cfv_oop[ak],
            "QQ ({}) should beat AK high ({})",
            a.cfv_oop[aa],
            a.cfv_oop[ak]
        );
    }
}
