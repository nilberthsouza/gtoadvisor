import { useState } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { Stack } from "../../components/Stack";
import { TextArea } from "../../components/TextArea";
import { formatStrategy } from "../../core/ranges/range-text";
import type { Strategy } from "../../core/ranges/strategy";

interface Props {
  open: boolean;
  strategy: Strategy | null;
  onClose: () => void;
}

export function ExportDialog({ open, strategy, onClose }: Props) {
  return (
    <Dialog open={open} title="Export range" onClose={onClose}>
      {open && strategy && <ExportText text={formatStrategy(strategy)} />}
    </Dialog>
  );
}

function ExportText({ text }: { text: string }) {
  const [message, setMessage] = useState("");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Copied.");
    } catch {
      setMessage("Could not copy. Select the text and copy it yourself.");
    }
  };

  return (
    <Stack>
      <TextArea
        label="Range text"
        hint="One line per action, in hand:weight notation."
        value={text}
        readOnly
        onFocus={(event) => event.target.select()}
      />
      <Stack row>
        <Button variant="primary" onClick={copy}>
          Copy
        </Button>
        <span role="status">{message}</span>
      </Stack>
    </Stack>
  );
}
