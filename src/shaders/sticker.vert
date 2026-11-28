// Vertex shader shared by both layers:
//   - the card underneath (uIsCard = 1): a flat plane, slightly behind;
//   - the sticker on top  (uIsCard = 0): a plane that curls up at one corner.
//
// Peel model (all in the sticker's local XY plane):
//   - The peel starts at uPeelCorner and moves along uPeelDirection.
//   - The fold line passes through foldPoint = corner + direction * distance
//     and is perpendicular to uPeelDirection.
//   - Every vertex between the corner and the fold line is "lifted":
//     it is wrapped around a cylinder of radius uCurlRadius lying on the fold line.
//     A vertex at distance `a` past the line ends up at angle theta = a / radius.
//   - Once theta reaches uMaxCurlAngle the flap continues as a straight sheet.

precision highp float;

attribute vec2 aPosition; // local XY on the flat sticker
attribute vec2 aUv;

uniform mat4 uProjectionView;
uniform mat4 uModel;
uniform mat3 uModelRotation;   // rotation part of uModel, for normals

uniform vec2  uPeelCorner;     // where the peel starts
uniform vec2  uPeelDirection;  // unit vector, from the corner into the sticker
uniform float uPeelDistance;   // how far the fold line has travelled
uniform float uCurlRadius;
uniform float uMaxCurlAngle;
uniform float uIsCard;

varying vec2 vUv;
varying vec2 vLocalPosition;  // flat position, used for rounded corners and shadow
varying vec3 vWorldPosition;
varying vec3 vNormal;         // world-space tangent frame of the bent surface
varying vec3 vTangent;
varying vec3 vBitangent;

const vec3 UP = vec3(0.0, 0.0, 1.0); // sticker surface normal when flat

const float CARD_DEPTH_OFFSET = -0.004; // keeps the card behind the sticker

void main() {
  vec2 position = aPosition;
  vUv = aUv;
  vLocalPosition = position;

  vec2 foldPoint = uPeelCorner + uPeelDirection * uPeelDistance;
  vec2 alongFold = vec2(-uPeelDirection.y, uPeelDirection.x); // direction of the fold line

  // Signed distance from the fold line (negative = on the peeled side)
  // and position along the fold line.
  float distanceFromFold = dot(position - foldPoint, uPeelDirection);
  float positionAlongFold = dot(position - foldPoint, alongFold);

  vec3 peelDir3 = vec3(uPeelDirection, 0.0);
  vec3 alongFold3 = vec3(alongFold, 0.0);

  vec3 bentPosition;
  float curlAngle = 0.0;

  bool isFlat = uIsCard > 0.5 || distanceFromFold >= 0.0;

  if (isFlat) {
    float depth = uIsCard > 0.5 ? CARD_DEPTH_OFFSET : 0.0;
    bentPosition = vec3(position, depth);
  } else {
    float distancePastFold = -distanceFromFold;
    float maxCurlLength = uMaxCurlAngle * uCurlRadius;
    vec3 pointOnFold = vec3(foldPoint, 0.0) + alongFold3 * positionAlongFold;

    if (distancePastFold < maxCurlLength) {
      // Wrapped around the cylinder.
      curlAngle = distancePastFold / uCurlRadius;
      bentPosition = pointOnFold
        - peelDir3 * uCurlRadius * sin(curlAngle)
        + UP * uCurlRadius * (1.0 - cos(curlAngle));
    } else {
      // End of the cylinder, then a straight flap.
      curlAngle = uMaxCurlAngle;
      vec3 curlEnd = pointOnFold
        - peelDir3 * uCurlRadius * sin(curlAngle)
        + UP * uCurlRadius * (1.0 - cos(curlAngle));
      vec3 flapDirection = -peelDir3 * cos(curlAngle) + UP * sin(curlAngle);
      bentPosition = curlEnd + flapDirection * (distancePastFold - maxCurlLength);
    }
  }

  // Bend the tangent frame together with the surface, so the normal map
  // still lines up on the curled part.
  // The component along the peel direction rotates by curlAngle,
  // the component along the fold line stays unchanged.
  vec3 bentPeelDir = peelDir3 * cos(curlAngle) - UP * sin(curlAngle);
  vec3 bentNormal = peelDir3 * sin(curlAngle) + UP * cos(curlAngle);

  // Local X axis = (1, 0) = peelDir * dir.x + alongFold * alongFold.x
  vec3 tangent = bentPeelDir * uPeelDirection.x + alongFold3 * alongFold.x;
  // Local Y axis = (0, 1)
  vec3 bitangent = bentPeelDir * uPeelDirection.y + alongFold3 * alongFold.y;

  vTangent = uModelRotation * tangent;
  vBitangent = uModelRotation * bitangent;
  vNormal = uModelRotation * bentNormal;

  vec4 worldPosition = uModel * vec4(bentPosition, 1.0);
  vWorldPosition = worldPosition.xyz;
  gl_Position = uProjectionView * worldPosition;
}
