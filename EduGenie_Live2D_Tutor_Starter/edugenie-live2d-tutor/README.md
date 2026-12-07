# EduGenie Live2D AI Tutor — Starter

This is a runnable React + TypeScript + Vite classroom shell using PixiJS 6 and `pixi-live2d-display`.

## 1. Install

```bash
npm install
npm run dev
```

Open http://localhost:5173

## 2. Add the licensed Live2D runtime

Obtain Cubism Core from the official Live2D Cubism SDK under its applicable terms. Put the web runtime here:

`public/lib/live2dcubismcore.min.js`

The runtime is intentionally not bundled in this starter.

## 3. Add your exported model

Export a Cubism model for embedded use and copy its complete folder to:

`public/avatars/modi-inspired/`

At minimum, the folder should contain:
- `modi.model3.json`
- the referenced `.moc3` file
- referenced texture `.png` files
- `.physics3.json` if exported
- motion files (`.motion3.json`) and expression files (`.exp3.json`) if exported

The exact filenames and paths must match those referenced inside `modi.model3.json`.

## 4. Motion group names

The component currently expects these motion groups:
- `Idle`
- `Listening`
- `Speaking`
- `Teaching`
- `Happy`

Rename the groups in `src/components/Live2DAvatar.tsx` to match the groups exported in your model. If a group is absent, that state simply has no matching authored motion.

## 5. Character source and rigging requirements

The generated character concept image is a visual reference only, not a rigged Live2D model. A Live2D artist must create a layered PSD/texture source and rig it in Live2D Cubism Editor.

Recommended layer groups:
- Head: face base, ears, neck, hair back, hair front, beard, moustache
- Eyes: left/right whites, irises, pupils, upper/lower lids, brows
- Mouth: inner mouth, upper/lower lip, teeth, tongue
- Body: torso, jacket front/back, kurta, collar, buttons, pocket square
- Arms: upper/lower arms and hands separated at joints
- Hands: open palm, pointing, explaining, folded/prayer gesture
- Legs: thighs, lower legs, shoes if full-body movement is needed
- Accessories: glasses, watch, optional details

Suggested parameters:
- `ParamAngleX`, `ParamAngleY`, `ParamAngleZ`
- `ParamEyeLOpen`, `ParamEyeROpen`
- `ParamEyeBallX`, `ParamEyeBallY`
- `ParamBrowLY`, `ParamBrowRY`
- `ParamMouthOpenY`, `ParamMouthForm`
- body angle and arm parameters
- physics parameters for hair, beard, jacket and cloth

Suggested motions:
- Idle breathing/blinking
- Welcome wave
- Listening
- Thinking
- Explain with right hand
- Explain with both hands
- Encourage/thumbs-up
- Conclusion/namaste

## 6. Voice and AI notes

This starter uses the browser Speech Synthesis API for a basic demo voice. It does not clone or imitate Narendra Modi's voice and does not provide phoneme-accurate lip sync.

For production:
1. Replace `getTutorAnswer()` in `src/App.tsx` with your authenticated EduGenie AI endpoint.
2. Use a licensed TTS provider/voice.
3. Prefer streamed audio with timestamps or phoneme/viseme events.
4. Drive the Live2D mouth parameter from the actual audio envelope or viseme timings.
5. Add cancellation/interrupt support to your streaming voice service.

Use a real person's likeness or cloned voice only with the required authorization and consent. An original educator voice is the fallback.

## 7. Important compatibility note

This starter pins `pixi-live2d-display` 0.4.0 with PixiJS 6.5.10 because that integration's published documentation targets PixiJS 6. It is a community integration, not the official Live2D SDK. For a long-lived commercial product, evaluate the current official Cubism SDK for Web and its licensing/redistribution requirements.

## 8. Troubleshooting

- Blank avatar: verify Cubism Core script loaded and the `.model3.json` path is correct.
- Model loads but no gesture: check motion group names in the exported model and `MOTION_GROUPS`.
- Missing textures: preserve the folder structure referenced in `.model3.json`.
- No microphone: use localhost or HTTPS and grant browser microphone permission.
- Browser speech unavailable: try a supported browser or integrate your own speech service.
