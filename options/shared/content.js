// What the three options say: the live site's content (src/content.js), with
// LatentZip, the newest project, first in the list. The live site itself is
// unchanged.
import { projects as live } from "../../src/content.js";

export { person, about, work, experience, contact, icons } from "../../src/content.js";

export const latentzip = {
  id: "latentzip",
  lede: "A neural image codec that turns a photo into a small .lz file and back, using neural networks instead of JPEG’s hand-designed rules.",
  features: [
    ["Learned compression", "An encoder network maps the photo to a compact latent, a learned entropy model estimates its size in bits, and a decoder network rebuilds the picture."],
    ["Early results", "The trained model averages 0.534 bits per pixel at 31.29 dB PSNR on the 24 Kodak images. It beats JPEG and roughly ties WebP."],
    ["Next steps", "The range coder that writes the real bitstream, the .lz file format and the command-line tool are still to be built."],
  ],
  stack: ["Python", "PyTorch"],
  tags: ["deep-learning", "image-compression", "neural-codec"],
  repo: "https://github.com/dhruvkshah75/LatentZip",
};

export const projects = [latentzip, ...live];
