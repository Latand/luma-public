# Third-party notices

## Included in the source and trainers

- Luma's original software is available under the [project MIT license](../LICENSE).
- The WebGL renderer and baked anatomy in `app/tract3d.js` and `app/tract3d.data.js` come from Chimera commit
  `e81bc07da858ec1b802e940c3459b6d0cb9ba38b`. Those files and `tools/gen_tract3d.ts` retain the
  [upstream MIT notice](https://github.com/Latand/chimera-vocal-synth/blob/e81bc07da858ec1b802e940c3459b6d0cb9ba38b/LICENSE).
- The baked head includes MakeHuman mesh and target data released under CC0 1.0. The
  [Chimera asset manifest](https://github.com/Latand/chimera-vocal-synth/blob/e81bc07da858ec1b802e940c3459b6d0cb9ba38b/docs/tract3d/head-asset.md)
  lists the inputs. See section C of the
  [pinned MakeHuman license](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.md).
- The CMU Pronouncing Dictionary is stored in `studio/data/cmudict.txt.gz` under its BSD-style
  [redistribution terms](../studio/data/CMUDICT-LICENSE.txt). The standalone trainer includes that notice beside
  its derived pronunciation data, along with the project MIT notice and the notices in the embedded Chimera code.

The interface uses system font stacks and inline SVG icons. The distribution includes the plain WebGL port
and ships without a Three.js package, font files, icon packages or MakeHuman application code.

## External tools and checkpoints

Python and JavaScript dependencies, FFmpeg, browser binaries and model checkpoints are obtained separately
and carry their own terms. Requirements and lockfiles describe dependencies. The source distribution includes
no downloaded model artifacts.

- The [MMS_FA checkpoint](https://docs.pytorch.org/audio/stable/generated/torchaudio.pipelines.MMS_FA.html) is
  licensed under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). The song auto-placement tool
  provisions it with `--download-models` and uses the cache during inference. Preparation can use that cache with
  `--auto-place`. The QA aligner and model benchmark can download the checkpoint on first use.
  [Torchaudio 2.10.0 code](https://github.com/pytorch/audio/blob/v2.10.0/LICENSE) is BSD-2-Clause.
- The benchmark's separate
  [WAV2VEC2_ASR_BASE_960H checkpoint](https://docs.pytorch.org/audio/stable/generated/torchaudio.pipelines.WAV2VEC2_ASR_BASE_960H.html)
  is distributed by Torchaudio under MIT.
- [SOFA code](https://github.com/qiuqiao/SOFA/blob/main/LICENSE) is MIT. The
  [English v100 sharing post](https://github.com/qiuqiao/SOFA/discussions/31) allows public and commercial use of
  voicebanks annotated with that model. The post and its linked release leave redistribution terms for the
  checkpoint and dictionary unspecified.

See [automatic placement models](SONG_AUTO_MODELS.md#candidates-and-sources) for the other benchmark candidates.
