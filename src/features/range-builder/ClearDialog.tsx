import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";

interface Props {
  open: boolean;
  onClear: () => void;
  onClose: () => void;
}

/** BR-10: clearing asks first. Locked combos stay, and the step can be undone. */
export function ClearDialog({ open, onClear, onClose }: Props) {
  return (
    <Dialog open={open} title="Clear range" onClose={onClose}>
      <p>Clear every combo that is not locked? You can undo this.</p>
      <Button variant="primary" onClick={onClear}>
        Clear
      </Button>
    </Dialog>
  );
}
