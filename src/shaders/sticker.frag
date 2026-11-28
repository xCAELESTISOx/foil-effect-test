// Fragment shader for both layers. Three surfaces are shaded here:
//   1. the card underneath (album art + soft shadow of the lifted flap);
//   2. the sticker front: wrinkled holographic foil with embossed text;
//   3. the sticker back: matte paper with the same wrinkles, mirrored.
//
// Textures:
//   uNormalMap  - tileable normal map of the wrinkles (tangent space, RGB)
//   uCardArt    - picture printed on the card
//   uTextLayer  - R: sharp text mask; G+B: blurred text as a 16-bit height map

#extension GL_OES_standard_derivatives : enable
precision highp float;

uniform sampler2D uNormalMap;
uniform sampler2D uCardArt;
uniform sampler2D uTextLayer;

uniform float uIsCard;
uniform vec2  uCardSize;
uniform float uCornerRadius;
uniform vec3  uCameraPosition;
uniform float uTime;

// Peel parameters (same as in the vertex shader), used for the card shadow.
uniform vec2  uPeelCorner;
uniform vec2  uPeelDirection;
uniform float uPeelDistance;

// Settings from the UI.
uniform float uWrinkleDepth;
uniform float uTextureScale;
uniform vec2  uTextureOffset;
uniform float uMetalness;
uniform float uIridescence;
uniform float uTextEmboss;
uniform float uTextMatte;
uniform float uBacksideWrinkle;
uniform vec2  uTextTexelSize;

varying vec2 vUv;
varying vec2 vLocalPosition;
varying vec3 vWorldPosition;
varying vec3 vNormal;
varying vec3 vTangent;
varying vec3 vBitangent;

const vec3 KEY_LIGHT  = normalize(vec3(-0.5, 0.8, 1.0));
const vec3 FILL_LIGHT = normalize(vec3(0.7, -0.4, 0.8));
const float TAU = 6.2831;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Signed distance to a rounded rectangle centred at the origin.
float roundedRectDistance(vec2 point, vec2 halfSize, float radius) {
  vec2 q = abs(point) - halfSize + radius;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

// Cheap thin-film interference: a rainbow that cycles as `phase` changes.
vec3 rainbow(float phase) {
  return 0.5 + 0.5 * cos(TAU * (phase + vec3(0.0, 0.33, 0.67)));
}

// Fake photo-studio environment: dark room, three softboxes and a horizon line.
// Metal has no colour of its own, it only reflects this.
float studioEnvironment(vec3 reflected) {
  float light = 0.03 + 0.12 * smoothstep(-0.4, 0.8, reflected.y);
  light += 1.1 * smoothstep(0.86, 0.985, dot(reflected, normalize(vec3(0.0, 0.35, 1.0))));
  light += 1.4 * smoothstep(0.9, 0.99, dot(reflected, normalize(vec3(-0.55, 0.6, 0.6))));
  light += 0.9 * smoothstep(0.92, 0.995, dot(reflected, normalize(vec3(0.65, -0.1, 0.75))));
  light += 0.7 * exp(-pow((reflected.y + 0.15) * 9.0, 2.0)) * smoothstep(0.2, 0.8, reflected.z);
  return light;
}

float specular(vec3 normal, vec3 viewDir, vec3 lightDir, float shininess) {
  return pow(max(dot(reflect(-lightDir, normal), viewDir), 0.0), shininess);
}

// Text height map is stored in two 8-bit channels for 16-bit precision:
// height = G + B / 255. Without this the emboss shows visible steps.
float textHeight(vec2 uv) {
  vec4 texel = texture2D(uTextLayer, uv);
  return texel.g + texel.b / 255.0;
}

// Slope of the text height map, in UV units.
vec2 textHeightSlope() {
  vec2 dx = vec2(uTextTexelSize.x, 0.0);
  vec2 dy = vec2(0.0, uTextTexelSize.y);
  float slopeX = (textHeight(vUv + dx) - textHeight(vUv - dx)) / (2.0 * uTextTexelSize.x);
  float slopeY = (textHeight(vUv + dy) - textHeight(vUv - dy)) / (2.0 * uTextTexelSize.y);
  // UV is stretched along Y (the card is taller than wide), compensate.
  return vec2(slopeX, slopeY * uCardSize.x / uCardSize.y);
}

// Tangent-space normal: wrinkles from the normal map plus the embossed text.
// `amount` scales everything (used to soften the paper side).
vec3 surfaceNormalTangentSpace(float amount) {
  vec2 normalMapUv = vUv * uTextureScale * vec2(1.0, uCardSize.y / uCardSize.x) + uTextureOffset;
  vec3 normal = texture2D(uNormalMap, normalMapUv).xyz * 2.0 - 1.0;

  normal.xy *= uWrinkleDepth * amount;
  // A raised bump tilts the normal away from the uphill direction.
  normal.xy -= textHeightSlope() * uTextEmboss * 0.012 * amount;
  return normalize(normal);
}

// Tangent space -> world space, using the bent frame from the vertex shader.
vec3 toWorld(vec3 tangentNormal) {
  return normalize(
    normalize(vTangent) * tangentNormal.x +
    normalize(vBitangent) * tangentNormal.y +
    normalize(vNormal) * tangentNormal.z
  );
}

// ---------------------------------------------------------------------------
// Surfaces
// ---------------------------------------------------------------------------

vec3 shadeCard() {
  vec3 color = texture2D(uCardArt, vUv).rgb;

  // Soft shadow where the sticker has been lifted, darkest at the fold line.
  vec2 foldPoint = uPeelCorner + uPeelDirection * uPeelDistance;
  float distanceFromFold = dot(vLocalPosition - foldPoint, uPeelDirection);
  float shadow = distanceFromFold < 0.0 ? 1.0 - 0.55 * exp(distanceFromFold / 0.07) : 1.0;

  float lighting = 0.8 + 0.2 * max(dot(normalize(vNormal), KEY_LIGHT), 0.0);
  return color * lighting * shadow;
}

vec3 shadePaperBack(vec3 viewDir) {
  vec3 tangentNormal = surfaceNormalTangentSpace(uBacksideWrinkle);
  // Seen from the other side, a ridge on the front is a groove on the back:
  // the same normal, flipped.
  vec3 normal = -toWorld(tangentNormal);

  float diffuse = max(dot(normal, KEY_LIGHT), 0.0) * 0.75 + max(dot(normal, FILL_LIGHT), 0.0) * 0.25;
  float crease = smoothstep(0.5, 1.0, tangentNormal.z); // steep areas are slightly darker
  float grain = fract(sin(dot(floor(vUv * vec2(900.0, 1125.0)), vec2(12.9898, 78.233))) * 43758.5453) * 0.035 - 0.0175;
  float sheen = 0.05 * specular(normal, viewDir, KEY_LIGHT, 10.0);

  vec3 paper = vec3(0.95, 0.94, 0.96);
  return paper * (0.4 + 0.6 * diffuse) * (0.8 + 0.2 * crease) + grain + sheen;
}

vec3 shadeFoil(vec3 viewDir, float edgeDistance) {
  vec3 normal = toWorld(surfaceNormalTangentSpace(1.0));
  vec3 reflected = reflect(-viewDir, normal);
  float facing = clamp(dot(normal, viewDir), 0.0, 1.0);
  float textMask = texture2D(uTextLayer, vUv).r;

  // Rainbow phase depends on viewing angle and normal, so every wrinkle
  // gets its own colour and colours shift when the card tilts.
  float phase = uTime * 0.03
    + textMask * 0.22            // shift colours under the text a bit
    + facing * 1.1
    + dot(normal.xy, vec2(0.9, 0.6)) * 0.85
    + (vUv.x * 0.6 + vUv.y * 0.4) * 0.35;

  float sparkle = specular(normal, viewDir, KEY_LIGHT, 90.0);

  // Look A: flat holographic film (colour everywhere, soft lighting).
  vec3 pastel = mix(rainbow(phase), vec3(0.95, 0.93, 1.0), 0.34);
  float skyLight = 0.35 + 0.65 * smoothstep(-0.3, 0.9, reflected.y);
  float softboxes = pow(max(dot(reflected, KEY_LIGHT), 0.0), 18.0)
                  + 0.6 * pow(max(dot(reflected, FILL_LIGHT), 0.0), 30.0);
  vec3 hologram = pastel * (0.5 + 0.45 * skyLight) + vec3(softboxes * 0.7 + sparkle * 1.3);

  // Look B: mirror-like metal foil. Brightness comes from the reflected
  // environment, the rainbow only tints those reflections.
  vec3 tint = mix(vec3(1.0), rainbow(phase + reflected.x * 0.6), uIridescence);
  vec3 metal = vec3(0.86, 0.87, 0.9) * studioEnvironment(reflected) * tint + vec3(sparkle * 1.6);

  vec3 color = mix(hologram, metal, uMetalness);

  // Optional matte ink on the letters, lit by the same wrinkled normal.
  vec3 ink = vec3(0.9, 0.89, 0.93) * (0.28 + 0.72 * max(dot(normal, KEY_LIGHT), 0.0))
           + 0.22 * specular(normal, viewDir, KEY_LIGHT, 8.0);
  ink *= mix(vec3(1.0), pastel, 0.18);
  color = mix(color, ink, textMask * uTextMatte);

  // Slightly darker rim along the edge.
  color *= 0.86 + 0.14 * smoothstep(0.0, 0.05, -edgeDistance);
  return color;
}

// ---------------------------------------------------------------------------

void main() {
  // Rounded corners with an anti-aliased edge.
  float edgeDistance = roundedRectDistance(vLocalPosition, uCardSize * 0.5, uCornerRadius);
  float edgeWidth = max(fwidth(edgeDistance), 0.0015);
  float alpha = 1.0 - smoothstep(-edgeWidth, 0.0, edgeDistance);
  if (alpha <= 0.0) discard;

  vec3 viewDir = normalize(uCameraPosition - vWorldPosition);

  vec3 color;
  if (uIsCard > 0.5) {
    color = shadeCard();
  } else if (!gl_FrontFacing) {
    color = shadePaperBack(viewDir);
  } else {
    color = shadeFoil(viewDir, edgeDistance);
  }

  // Premultiplied alpha.
  gl_FragColor = vec4(color * alpha, alpha);
}
