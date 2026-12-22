# Jonathan’s training tools

Start with the [Python setup](../docs/SETUP.md#6-optional-python-and-notebook-setup). Run all commands from the repository root.

## Try the existing policy

```sh
python -m chess_ml_baseline predict --checkpoint models/jonathan.pt --fen "7k/P7/8/8/8/8/8/7K w - - 0 1"
```

Expect a JSON list of up to five legal moves with raw model scores. Use the [UCI instructions](../chess_uci_adapter/README.md) to play this network in a desktop GUI.

## Train the small example

Build [the sample dataset](../chess_dataset_builder/README.md) once, then run the following command. If you already used `runs/first-fit`, choose a fresh output folder.

```sh
python -m chess_ml_baseline train --dataset runs/first-data --output runs/first-fit --epochs 2 --batch-size 64
```

The selected checkpoint is `runs/first-fit/policy.pt`. Try it with the prediction command above by changing the checkpoint path. [Train.ipynb](../Train.ipynb) runs a longer version, plots loss and exercises UCI.

## Train the deployed architecture

Use [the Lichess corpus walkthrough](../docs/SETUP.md#8-train-on-lichess-games) or [automatic training](../docs/SETUP.md#9-automatic-neural-training). Both use the shared scorer for legal moves. The baseline and spatial formats have different training inputs. Preserve `models/jonathan.pt` before replacing it. Review [metrics and limits](../docs/MODEL.md) and [training data credits](../docs/CREDITS.md).
