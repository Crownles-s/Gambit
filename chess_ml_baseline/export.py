"""Export the versioned PyTorch state to a browser-readable float32 file."""

import argparse
from pathlib import Path
from tempfile import NamedTemporaryFile

from .model import load_policy, SpatialNet


def export(checkpoint: Path, target: Path) -> None:
    policy = load_policy(checkpoint)
    with NamedTemporaryFile(dir=target.parent, delete=False) as output:
        output.write(b"GSP2" if isinstance(policy, SpatialNet) else b"VGP1")
        for tensor in policy.state_dict().values():
            output.write(tensor.detach().numpy().astype("<f4", copy=False).tobytes())
    Path(output.name).replace(target)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("target", type=Path, nargs="?", default=Path("public/policy.bin"))
    args = parser.parse_args()
    export(args.checkpoint, args.target)
