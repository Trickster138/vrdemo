URL:
https://trickster138.github.io/vrdemo/

Hardware:
Apple Mac Studio M1 Max 32gb Unified Memory 24c GPU 512gb SSD

LLM:
Qwen4-35B-A3B-Cloudroom-4bit - https://huggingface.co/davidondrej/Qwen4-35B-A3B-Cloudroom-GGUF

Prompt:
Build me a WebXR experience for Meta Quest 3 using Three.js. It should be:

Concept: Futuristic Spaceship Apartment
A cozy yet futuristic bedroom/living space inside a spaceship, inspired by those viral YouTube/TikTok spaceships bedrooms. Think sci-fi luxury meets comfort.

Key Features:
Large panoramic window — curved floor-to-ceiling window showing animated stars/space (slow parallax starfield with occasional shooting stars and a distant nebula/planet)
Bed — low-profile, futuristic platform bed with ambient underglow lighting
Desk area — holographic-style floating screens/displays (can be simple glowing planes with text/icons)
Lighting — warm ambient interior lights mixed with cool blue/purple accent strips along walls and floor edges. Subtle pulsing/breathing effect on the accent lights
Walls/ceiling — sleek panels, metallic textures, subtle rivets/seams for detail
Atmosphere — slight fog/haze inside the room, gentle hum of spaceship ambience if possible
Interactive elements:
Look around freely with headset (6DOF)
Controller ray interaction to "touch" objects
Toggle lights on/off with a wall panel
Window brightness adjustable via a simple UI panel
Floor — reflective/glossy dark floor with subtle grid lines or ambient light strips
Technical Requirements:
Three.js + WebXR (using renderer.xr.enabled = true)
Controller model rendering for Quest 3
Responsive and performant on Quest 3 browser
Single HTML file OR minimal file structure (index.html + main.js)
Use CDN imports for Three.js (no npm/build step needed)
Smooth locomotion optional (teleport or simple thumbstick movement)
Style:
Colour palette: dark greys, deep blues, purple accents, warm amber highlights
Clean, minimalist sci-fi aesthetic — not cluttered
Reference: IKEA + NASA meets Blade Runner 2049
