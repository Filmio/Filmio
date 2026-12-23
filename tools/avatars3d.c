// Eigen 3D-avatars voor Watchtivo: gezichten als wiskundige vormen (SDF), met zacht licht en schaduw.
// gcc -O3 -march=native -ffast-math -fopenmp avatars3d.c -o avatars3d -lm
// ./avatars3d <nummer> <grootte> <samples> uit.ppm
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct { float x, y, z; } V;
static inline V v(float x, float y, float z) { V a = {x, y, z}; return a; }
static inline V add(V a, V b) { return v(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V sub(V a, V b) { return v(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline V mul(V a, float s) { return v(a.x * s, a.y * s, a.z * s); }
static inline V had(V a, V b) { return v(a.x * b.x, a.y * b.y, a.z * b.z); }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline float len(V a) { return sqrtf(dot(a, a)); }
static inline V norm(V a) { return mul(a, 1.f / (len(a) + 1e-9f)); }
static inline V cross(V a, V b) { return v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline float cl(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline V mix(V a, V b, float t) { return add(mul(a, 1 - t), mul(b, t)); }
static inline float ss(float a, float b, float x) { float t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline float smin(float a, float b, float k) { float h = fmaxf(k - fabsf(a - b), 0) / k; return fminf(a, b) - h * h * k * .25f; }
static inline float smax(float a, float b, float k) { return -smin(-a, -b, k); }
static inline V hex(unsigned h) { V c = v(((h >> 16) & 255) / 255.f, ((h >> 8) & 255) / 255.f, (h & 255) / 255.f); return v(powf(c.x, 2.2f), powf(c.y, 2.2f), powf(c.z, 2.2f)); }
static inline float ell(V p, V r) { float k0 = len(v(p.x / r.x, p.y / r.y, p.z / r.z)), k1 = len(v(p.x / (r.x * r.x), p.y / (r.y * r.y), p.z / (r.z * r.z))); return k0 * (k0 - 1) / (k1 + 1e-6f); }
static inline float cap(V p, V a, V b, float ra, float rb) { V pa = sub(p, a), ba = sub(b, a); float h = cl(dot(pa, ba) / dot(ba, ba), 0, 1); return len(sub(pa, mul(ba, h))) - mixf(ra, rb, h); }
static inline float torY(V p, float R, float r) { float q = sqrtf(p.x * p.x + p.z * p.z) - R; return sqrtf(q * q + p.y * p.y) - r; }
static inline float rbox(V p, V b, float r) { V q = v(fabsf(p.x) - b.x + r, fabsf(p.y) - b.y + r, fabsf(p.z) - b.z + r); V m = v(fmaxf(q.x, 0), fmaxf(q.y, 0), fmaxf(q.z, 0)); return len(m) + fminf(fmaxf(q.x, fmaxf(q.y, q.z)), 0) - r; }
static inline V rotx(V p, float a) { float c = cosf(a), s = sinf(a); return v(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
static inline V roty(V p, float a) { float c = cosf(a), s = sinf(a); return v(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
static inline V rotz(V p, float a) { float c = cosf(a), s = sinf(a); return v(c * p.x - s * p.y, s * p.x + c * p.y, p.z); }

enum { SKIN, EYE, HAIR, BROW, TEETH, TONGUE, GLASS, CLOTH, CLOTH2, METAL, GLOW, MASK, GEM, BEARD, VISOR, HAT, HATB, HORN, DARK, NM };
enum { H_BALD, H_SWEEP, H_BOB, H_LONG, H_AFRO, H_BUN, H_SPIKE, H_PIXIE, H_BUZZ, H_PIGTAILS, H_FLAME, H_SIDE, H_NONE, H_WAVE, H_PEAK };
enum { C_TEE, C_SHIRT, C_TURTLE, C_SCARF, C_HOODIE, C_HERO, C_BOW, C_BEADS, C_VAMP };
enum { HT_NONE, HT_WIZARD, HT_COWBOY, HT_FEDORA, HT_TRICORN, HT_CROWN, HT_VIKING, HT_KNIGHT };
enum { K_HUMAN, K_DRAGON, K_DINO, K_CYCLOPS, K_ALIEN, K_WOLF };
enum { FANGS = 1, PATCH = 2, STITCH = 4 };
enum { M_SMILE, M_OPEN, M_SMIRK, M_KID };
typedef struct {
  const char *name; unsigned bg, skin; float hw, jw, jl, nose, ear, age; // age: 0 kind, .5 volwassen, 1 oud
  unsigned iris; int hair; unsigned hairc; unsigned browc; float brow, browtilt;
  int mouth; int glasses; unsigned glassc; int beard; unsigned beardc; // glasses 1 rond, 2 hoekig, 3 vlinder. beard 1 vol, 2 snor, 3 sik
  int cloth; unsigned c1, c2; int mask; unsigned maskc; int extra; // mask 1 oogmasker, 2 kap met kam, 3 helm met vizier, 4 robot, 5 hoofdband, 6 bril op voorhoofd, 7 ninja, 8 mummie
  int hat; unsigned hatc, hatc2; int fx, kind; float zoom, up; // zoom 0 = gewoon; up schuift het beeld omhoog voor hoge hoeden
} C;
static const C chars[] = {
#include "avatars3d_figuren.h"
};
static C c;
static int kid;
static V EC = {.35f, .1f, .65f}; static float ER = .24f; // oog

static float strands(V p, float f) { float a = atan2f(p.x, p.z + .3f); return sinf(a * f + 2.5f * sinf(p.y * 2.1f)) * .5f + sinf(a * f * 2.3f + p.y * 3) * .25f; }
static float bumps(V p, float s) { return sinf(p.x * s) * sinf(p.y * s + 1.3f) * sinf(p.z * s + .7f); }

static float mouth2d(V p, float *in) { // negatief binnen de mondopening
  float w = (c.mouth == M_KID ? .25f : .33f) * mixf(.9f, 1, c.jw), h = c.mouth == M_OPEN ? .23f : c.mouth == M_KID ? .2f : 0;
  float x = p.x, y0 = -.53f * c.jl + .02f;
  if (c.mouth == M_SMIRK) x += .04f, y0 += .12f * x;
  float up = y0 + .75f * x * x, t = 1 - (x / w) * (x / w);
  float dn = up - h * sqrtf(fmaxf(t, 0));
  float dv = fmaxf(p.y - up, dn - p.y), dx = fabsf(x) - w;
  *in = up;
  return (h > 0 ? smax(dv, dx, .05f) : fmaxf(fabsf(p.y - up), dx)) * .6f;
}
static float cranium(V p) { return ell(sub(p, v(0, .25f, -.05f)), v(.9f * c.hw, kid ? .98f : .95f, .9f)); }
static float skin(V p, int full) {
  V q = v(fabsf(p.x), p.y, p.z);
  float d = cranium(p);
  d = smin(d, ell(sub(p, v(0, -.38f * c.jl, .06f)), v(.7f * c.jw, .66f * c.jl, .74f)), .32f);
  d = smin(d, len(sub(q, v(.4f * c.jw, -.25f, .5f))) - (kid ? .31f : .27f), .22f);
  d = smin(d, len(sub(p, v(0, -.9f * c.jl, .46f))) - .17f, .22f);
  if (c.age > .8f) d = smin(d, ell(sub(p, v(0, -1.02f * c.jl, .1f)), v(.42f * c.jw, .24f, .42f)), .2f); // onderkin
  // oogkassen
  d = smax(d, -(len(sub(q, v(.35f, .1f, 1.0f))) - .2f), .2f);
  // neus
  float n = c.nose;
  float nd = cap(p, v(0, .16f, .78f), v(0, -.1f, .93f), .075f, .1f * n);
  nd = smin(nd, ell(sub(p, v(0, -.17f, .98f)), v(.165f * n, .145f * n, .17f * n)), .12f);
  nd = smin(nd, len(sub(q, v(.125f * n, -.2f, .88f))) - .085f * n, .08f);
  d = smin(d, nd, .1f);
  // oren
  V e = roty(sub(q, v(.93f * c.hw, -.03f, -.02f)), -.5f);
  float ed = ell(e, v(.085f, .235f * c.ear, .165f * c.ear));
  ed = smax(ed, -ell(sub(e, v(.09f, .01f, .03f)), v(.07f, .15f * c.ear, .09f * c.ear)), .05f);
  d = smin(d, ed, .07f);
  // hals
  d = smin(d, cap(p, v(0, -.8f, -.12f), v(0, -1.8f, -.2f), kid ? .26f : .34f, kid ? .3f : .4f), .16f);
  // oogleden
  V ec = v(.35f, .1f, .65f);
  V le = sub(q, ec);
  float lid = len(le) - .262f;
  float open = c.age > .8f ? .07f : kid ? .125f : .095f;
  float cut = fminf(open + .06f * le.x - .5f * le.x * le.x - le.y, le.y + .115f - .02f * c.age - .4f * le.x * le.x); // >0 = open
  d = smin(d, smax(lid, cut * .9f, .03f), .03f);
  if (c.age > .8f) { // wallen, lachrimpels en voorhoofd
    float bag = cap(q, v(.22f, -.13f, .87f), v(.5f, -.1f, .74f), .035f, .03f); d = smin(d, bag, .08f);
    float fold = cap(q, v(.2f, -.2f, .92f), v(.43f, -.5f, .66f), .018f, .014f); d = smax(d, -fold, .07f);
    if (p.y > .5f && p.y < .95f && p.z > .3f) d += .006f * sinf(p.y * 42) * ss(.5f, .6f, p.y) * ss(.95f, .8f, p.y);
  } else if (!kid) { float fold = cap(q, v(.22f, -.24f, .9f), v(.42f, -.46f, .7f), .01f, .008f); d = smax(d, -fold, .05f); }
  if (full && p.z > .2f) {
    float up, m = mouth2d(p, &up);
    if (c.mouth == M_OPEN || c.mouth == M_KID) {
      d = smin(d, smax(fabsf(m) - .03f, d - .018f, .03f), .04f); // lippen
      d = smax(d, -fmaxf(m, .35f - p.z), .035f);
    } else {
      float lip = cap(v(p.x, p.y - (up - .055f), p.z), v(-.13f, 0, .78f), v(.13f, 0, .78f), .055f, .055f); d = smin(d, lip, .08f);
      d = smax(d, -(m - .012f), .045f);
      d = smax(d, -(len(sub(q, v(.37f, up, .68f))) - .03f), .05f);
    }
  }
  return d;
}
static float hair(V p) {
  if (c.hair == H_NONE) return 9;
  V q = v(fabsf(p.x), p.y, p.z);
  float hw = c.hw, base = cranium(p), g = strands(p, 16), d = 9;
  float face = ell(sub(p, v(0, -.2f, .85f)), v(.76f * hw, .82f, .8f)); // vrij te houden gezicht
  switch (c.hair) {
    case H_BALD: d = smax(ell(sub(q, v(.72f * hw, .08f, -.25f)), v(.28f, .36f, .5f)), .2f - base * 4 - .2f, .05f) + .016f * g; d = smin(d, smax(base - .07f, p.z + .35f, .1f) + (p.y > .55f ? (p.y - .55f) * .8f : 0) + .012f * g, .1f); break;
    case H_BUZZ: d = smax(base - .035f, -(ell(sub(p, v(0, -.15f, .85f)), v(.8f * hw, .85f, .8f))), .04f); d = fmaxf(d, -.25f - p.y - (p.z < 0 ? .3f : 0)); d += .006f * bumps(p, 60); break;
    case H_SWEEP: {
      d = smax(base - .1f, -face, .08f); d = fmaxf(d, -.1f - p.y - (p.z < -.1f ? .35f : 0));
      V t = sub(p, v(.08f, 1.12f, .32f)); t = rotz(t, .22f);
      d = smin(d, ell(t, v(.72f * hw, .27f, .52f)), .16f);
      d = smin(d, ell(sub(p, v(-.38f, 1.12f, .48f)), v(.38f, .22f, .32f)), .12f);
      float u = p.x * .9f - p.z * .5f + p.y * .35f; d += .02f * sinf(u * 24 + 2 * sinf(p.z * 3)) + .008f * sinf(u * 53); break; }
    case H_SIDE: { // scheiding opzij, volwassen
      d = smax(base - .09f, -face, .06f); d = fmaxf(d, -.12f - p.y - (p.z < -.1f ? .35f : 0));
      d = smin(d, ell(rotz(sub(p, v(.16f, .98f, .42f)), -.28f), v(.66f * hw, .22f, .44f)), .1f);
      d = smax(d, -cap(p, v(-.42f, 1.02f, .62f), v(-.36f, 1.25f, -.3f), .03f, .03f), .06f);
      float u = p.x * .5f + p.y - p.z * .3f; d += .013f * sinf(u * 34); break; }
    case H_BOB: case H_LONG: {
      float lo = c.hair == H_BOB ? -.72f : -1.75f;
      d = base - .13f;
      float side = ell(sub(q, v(.72f * hw, lo * .42f, -.12f)), v(.36f, .75f - lo * .35f, .58f));
      float back = ell(sub(p, v(0, lo * .4f, -.4f)), v(.95f * hw, .85f - lo * .35f, .5f));
      d = smin(d, smin(side, back, .2f), .2f); d = smax(d, lo - p.y, .16f);
      d = smax(d, -ell(sub(p, v(0, -.42f, .95f)), v(.68f * hw, 1.02f, .92f)), .1f);
      // pony schuin over het voorhoofd
      float fr = ell(rotz(sub(p, v(.24f, .78f, .62f)), .5f), v(.58f, .24f, .3f)); d = smin(d, fr, .08f);
      fr = ell(rotz(sub(p, v(-.5f, .72f, .5f)), -.75f), v(.42f, .2f, .3f)); d = smin(d, fr, .06f);
      d += .015f * sinf((p.x * 1.0f + p.z * .55f) * 30 + 1.6f * sinf(p.y * 2.6f)) ; break; }
    case H_WAVE: {
      d = base - .15f; float w = .07f * sinf(p.y * 6 + p.z * 2);
      float side = ell(sub(v(q.x + w, p.y, p.z), v(.86f * hw, -.55f, -.08f)), v(.38f, 1.1f, .55f));
      d = smin(d, smin(side, ell(sub(p, v(0, -.4f, -.45f)), v(1.0f * hw, 1.15f, .5f)), .2f), .2f); d = smax(d, -1.5f - p.y, .15f);
      d = smax(d, -ell(sub(p, v(0, -.38f, .95f)), v(.7f * hw, 1.05f, .92f)), .1f);
      float fr = ell(rotz(sub(p, v(.42f, .82f, .56f)), .65f), v(.5f, .24f, .32f)); d = smin(d, fr, .08f);
      fr = ell(rotz(sub(p, v(-.36f, .86f, .58f)), -.5f), v(.46f, .22f, .3f)); d = smin(d, fr, .06f);
      d += .02f * sinf((q.x + w * 1.5f + p.z * .5f) * 26); break; }
    case H_AFRO: {
      d = ell(sub(p, v(0, .5f, -.14f)), v(1.22f * hw, 1.02f, 1.02f)); d = smax(d, -ell(sub(p, v(0, -.32f, .95f)), v(.78f * hw, .98f, .85f)), .12f);
      d = smax(d, -.35f - p.y, .15f);
      float s = 9; d += .05f * (bumps(p, s) + .6f * bumps(add(p, v(.3f, .1f, .2f)), s * 1.7f)); d *= .75f; break; }
    case H_BUN: {
      d = smax(base - .08f, -face, .06f); d = fmaxf(d, -.15f - p.y - (p.z < -.1f ? .3f : 0));
      d += .011f * sinf(atan2f(p.x, 1.35f - p.y) * 46);
      float b = len(sub(p, v(0, 1.42f, -.12f))) - .34f + .016f * sinf(p.y * 30 + 4 * p.x); d = smin(d, b, .06f); break; }
    case H_SPIKE: {
      d = smax(base - .09f, -face, .06f); d = fmaxf(d, -.12f - p.y - (p.z < -.1f ? .3f : 0));
      static const float sp[][5] = {{-.55f, .85f, .45f, -.95f, 1.25f}, {-.25f, 1.05f, .55f, -.42f, 1.55f}, {.1f, 1.1f, .55f, .12f, 1.65f}, {.42f, 1.0f, .5f, .68f, 1.45f}, {.68f, .8f, .3f, 1.08f, 1.12f}, {-.1f, 1.15f, 0, -.15f, 1.62f}, {.35f, 1.1f, 0, .48f, 1.5f}, {-.45f, 1.05f, 0, -.7f, 1.42f}};
      for (int i = 0; i < 8; i++) d = smin(d, cap(p, v(sp[i][0], sp[i][1], sp[i][2]), v(sp[i][3], sp[i][4], sp[i][2] + .12f), .25f, .03f), .1f);
      d += .009f * sinf(p.x * 34 + p.y * 3 + 2 * sinf(p.z * 3)) * ss(1.25f, .8f, p.y); break; }
    case H_PEAK: { // strak naar achteren met een punt
      d = smax(base - .07f, -ell(sub(q, v(.44f, .02f, .95f)), v(.5f, .82f, .62f)), .05f); d = smax(d, -ell(sub(p, v(0, -.4f, .95f)), v(.7f, .85f, .8f)), .05f); d = fmaxf(d, -.15f - p.y - (p.z < -.1f ? .3f : 0));
      d += .011f * sinf(atan2f(p.x, 1.9f - p.y) * 60); break; }
    case H_PIXIE: {
      d = smax(base - .13f, -ell(sub(p, v(0, -.3f, .92f)), v(.74f * hw, .92f, .85f)), .08f); d = fmaxf(d, -.28f - p.y);
      d = smin(d, ell(rotz(sub(p, v(.22f, .86f, .55f)), .38f), v(.68f, .27f, .36f)), .1f);
      d = smin(d, ell(sub(q, v(.86f * hw, .08f, .16f)), v(.16f, .34f, .3f)), .1f);
      float u = p.x * .9f + p.y * .55f; d += .017f * sinf(u * 27 + 1.5f * sinf(p.z * 4)); break; }
    case H_PIGTAILS: {
      d = smax(base - .08f, -face, .06f); d = fmaxf(d, -.15f - p.y - (p.z < -.1f ? .3f : 0));
      d = smin(d, ell(rotz(sub(p, v(.2f, .88f, .6f)), .3f), v(.56f, .16f, .26f)), .08f);
      float t = ell(rotz(sub(q, v(1.24f * hw, -.02f, -.2f)), .28f), v(.27f, .55f, .27f)); d = smin(d, t, .03f);
      d = smin(d, len(sub(q, v(1.0f * hw, .42f, -.2f))) - .15f, .05f); d += .013f * sinf((q.x + p.y * .3f) * 40); break; }
    case H_FLAME: {
      d = smax(base - .1f, -face, .07f); d = fmaxf(d, -.1f - p.y - (p.z < -.1f ? .3f : 0));
      for (int i = 0; i < 9; i++) { float a = -1.05f + i * .2625f, r = 1.0f + .06f * (i & 1), h = 1.62f + .28f * sinf(i * 2.4f + 1);
        d = smin(d, cap(p, v(sinf(a) * r * .8f, .3f + cosf(a) * .85f, .25f - .1f * (i % 3)), v(sinf(a) * h * .72f + .14f, .22f + cosf(a) * h * .95f, .1f), .26f, .02f), .12f); }
      d += .012f * sinf(p.y * 14 + p.x * 9); break; }
  }
  return d * .85f;
}
static float beard(V p) {
  if (!c.beard) return 9;
  V q = v(fabsf(p.x), p.y, p.z); float d = 9, up;
  if (c.beard == 1) {
    d = ell(sub(p, v(0, -.66f * c.jl, .2f)), v(.74f * c.jw, .62f, .7f));
    d = smin(d, ell(sub(q, v(.72f * c.jw, -.22f, .12f)), v(.13f, .42f, .3f)), .12f);
    d = smax(d, -ell(sub(p, v(0, -.06f, .95f)), v(.62f, .42f, .8f)), .08f);
    float m = mouth2d(p, &up); d = smax(d, -fmaxf(m - .07f, .3f - p.z), .06f);
    d += .017f * sinf(p.x * 30 + 3 * sinf(p.y * 5)) + .008f * bumps(p, 24);
  }
  if (c.beard == 3) { d = ell(sub(p, v(0, -.98f * c.jl, .56f)), v(.2f, .24f, .17f)); d += .01f * sinf(p.x * 40); }
  if (c.beard == 1 || c.beard == 2) { float m = cap(q, v(.05f, -.36f, .97f), v(.36f, -.44f - (c.beard == 2 ? .03f : 0), .78f), .085f, .035f); m += .01f * sinf((q.x + p.y * .6f) * 45); d = fminf(d, m); }
  return d * .9f;
}
static float glasses(V p) {
  if (!c.glasses) return 9;
  V q = v(fabsf(p.x), p.y, p.z); float r = .034f, d;
  V g = sub(q, v(.385f, .09f, 1.05f)); g = roty(g, .2f);
  if (c.glasses == 1) { float a = sqrtf(g.x * g.x + g.y * g.y) - .29f; d = sqrtf(a * a + g.z * g.z) - r; }
  else {
    float sx = .31f, sy = c.glasses == 3 ? .2f : .225f; V h = g; if (c.glasses == 3) h.y -= .22f * h.x + .02f;
    float qx = fabsf(h.x) - sx + .13f, qy = fabsf(h.y) - sy + .13f, a = sqrtf(fmaxf(qx, 0) * fmaxf(qx, 0) + fmaxf(qy, 0) * fmaxf(qy, 0)) + fminf(fmaxf(qx, qy), 0) - .13f;
    d = sqrtf(a * a + g.z * g.z) - r * 1.25f;
  }
  d = smin(d, cap(q, v(0, .17f, 1.13f), v(.1f, .13f, 1.1f), .03f, .03f), .03f);
  d = smin(d, cap(q, v(.7f, .15f, .97f), v(.98f * c.hw, .12f, .05f), .03f, .028f), .03f);
  return d;
}
static float cloth(V p, float *second) {
  V q = v(fabsf(p.x), p.y, p.z); float s = kid ? .85f : 1; *second = 9;
  float d = ell(sub(p, v(0, -2.18f, -.12f)), v(1.42f * s, .82f, .72f));
  d = smin(d, cap(q, v(0, -1.7f, -.12f), v(1.05f * s, -2.1f, -.12f), .3f, .4f), .2f);
  V n = sub(p, v(0, -1.42f, -.1f)); n = rotx(n, .22f);
  switch (c.cloth) {
    case C_TEE: *second = torY(n, .47f * s, .06f); break;
    case C_BEADS: { float a = atan2f(n.x, n.z); float k = roundf(a * 13 / 3.14159f) * 3.14159f / 13; V b = v(sinf(k) * .56f, -.06f, cosf(k) * .56f); *second = len(sub(n, b)) - .068f; break; }
    case C_TURTLE: d = smin(d, fmaxf(fabsf(sqrtf(p.x * p.x + (p.z + .13f) * (p.z + .13f)) - .44f * s) - .07f, fabsf(p.y + 1.33f) - .2f) - .03f + .01f * sinf(atan2f(p.x, p.z) * 40), .1f); break;
    case C_SCARF: { V t = n; t.y += .05f * sinf(3 * atan2f(n.x, n.z)); float x = torY(t, .5f, .19f) + .02f * sinf(atan2f(n.x, n.z) * 9 + 14 * n.y); *second = smin(x, torY(sub(t, v(0, -.17f, .04f)), .56f, .16f), .06f); break; }
    case C_HOODIE: { *second = torY(sub(n, v(0, .02f, -.1f)), .6f * s, .17f); float st = cap(q, v(.17f, -1.72f, .52f), v(.2f, -2.2f, .66f), .028f, .028f); *second = fminf(*second, st); break; }
    case C_SHIRT: case C_BOW: {
      V a = sub(q, v(.25f, -1.47f, .42f)); a = rotz(rotx(roty(a, -.45f), .35f), -.75f); *second = rbox(a, v(.25f, .12f, .045f), .04f); *second = fminf(*second, fmaxf(fabsf(sqrtf(p.x * p.x + (p.z + .1f) * (p.z + .1f)) - .43f) - .03f, fabsf(p.y + 1.42f) - .09f) - .02f);
      if (c.cloth == C_BOW) { float w = fminf(ell(sub(q, v(.17f, -1.6f, .62f)), v(.15f, .11f, .07f)), len(sub(p, v(0, -1.6f, .66f))) - .07f); *second = fminf(*second, w); }
      break; }
    case C_VAMP: { float R = .72f + .42f * (p.y + 1.5f), r = sqrtf(p.x * p.x + (p.z + .1f) * (p.z + .1f)), a = fabsf(atan2f(p.x, p.z + .1f)); float w = smax(fabsf(r - R) - .035f, fabsf(p.y + 1.1f) - (.18f + .4f * ss(.5f, 1.3f, a)), .05f); w = smax(w, (.55f - a) * r, .05f) * .75f;
      *second = smin(w, ell(sub(p, v(0, -2.05f, -.5f)), v(1.7f, .9f, .4f)), .1f); break; }
    case C_HERO: { float cape = smin(torY(rotx(sub(p, v(0, -1.52f, -.2f)), .45f), .6f, .12f), ell(sub(p, v(0, -2.0f, -.55f)), v(1.7f, .95f, .32f)), .2f); *second = cape + .016f * sinf(p.x * 13); break; }
  }
  return d;
}
static float maskshell(V p, float sk) {
  V q = v(fabsf(p.x), p.y, p.z);
  if (c.mask == 1) { // oogmasker
    float o = ell(sub(v(q.x, q.y - .1f * q.x, q.z), v(.36f, .08f, .8f)), v(.47f, .27f, .6f)); o = smin(o, cap(q, v(0, .1f, .9f), v(.2f, .1f, .9f), .13f, .15f), .1f);
    float d = smax(sk - .03f, o, .03f); return smax(d, -(ell(sub(q, v(.35f, .1f, .95f)), v(.225f, .165f, .5f))), .03f);
  }
  if (c.mask == 2) { // kap met kam
    float d = smax(fminf(sk, cranium(p)) - .05f, -ell(sub(p, v(0, -.62f, .95f)), v(.52f, .56f, .7f)), .05f); d = fmaxf(d, -1.15f - p.y);
    d = smax(d, -(ell(sub(q, v(.35f, .1f, .95f)), v(.225f, .165f, .5f))), .03f);
    float fin = fmaxf(ell(sub(p, v(0, .75f, -.05f)), v(.3f, .82f, .98f)), fabsf(p.x) - .055f) - .02f; return smin(d, fin, .08f);
  }
  if (c.mask == 3) { // helm
    float d = ell(sub(p, v(0, .12f, -.03f)), v(1.16f * c.hw, 1.28f, 1.14f)); d = fabsf(d + .03f) - .04f;
    d = smax(d, -rbox(sub(p, v(0, -.06f, 1.0f)), v(.76f, .66f, .9f), .3f), .06f); d = fmaxf(d, -1.05f - p.y);
    d = smin(d, len(sub(q, v(1.13f * c.hw, 0, 0))) - .2f, .06f); return d;
  }
  if (c.mask == 7 || c.mask == 8) { // ninja en mummie: alles ingepakt behalve de ogen
    float o = fminf(sk, cranium(p)) - .07f;
    if (c.mask == 8) { float u = p.y * 4.6f + .35f * sinf(p.x * 2.2f + 1) + .5f * p.x * (p.y > .35f ? 1 : -.6f), f = u - floorf(u); o += .045f * f - .02f + .008f * bumps(p, 45); o = smax(o, -(ell(sub(p, v(.02f, -.5f, .95f)), v(.4f, .2f, .4f))), .03f); }
    else o += .012f * sinf(p.y * 16 + 3 * p.x * p.x);
    o = smax(o, -ell(sub(p, v(0, .12f, 1.0f)), v(.76f, c.mask == 8 ? .2f : .24f, .75f)), .03f);
    if (c.mask == 7) { float b = smax(cranium(p) - .13f, fabsf(p.y - .56f - .06f * p.z) - .085f, .03f); o = fminf(o, b); b = smin(cap(p, v(.95f, .5f, -.3f), v(1.5f, .72f, -.25f), .09f, .13f), cap(p, v(.95f, .5f, -.3f), v(1.48f, .3f, -.2f), .09f, .13f), .05f); o = fminf(o, smax(b, fabsf(p.z + .28f) - .06f, .04f)); }
    return o * .75f;
  }
  if (c.mask == 5) { // hoofdband
    float b = cranium(p) - .13f; return smax(b, fabsf(p.y - .62f - .1f * p.z) - .07f, .04f); }
  if (c.mask == 6) { // vliegbril op het voorhoofd
    V g = sub(q, v(.33f, .74f, .84f)); g = rotx(g, .55f); float a = sqrtf(g.x * g.x + g.y * g.y); float d = fmaxf(fabsf(a - .25f) - .035f, fabsf(g.z) - .09f) - .02f;
    float b = smax(cranium(p) - .15f, fabsf(p.y - .68f - .02f * p.z) - .075f, .03f); b = smax(b, -(len(g) - .3f), .03f); return fminf(d, b); }
  return 9;
}

static V hatspace(V p) { return rotx(sub(p, v(0, c.hat == HT_CROWN ? .86f : .6f, -.06f)), -.13f); }
static float hat(V p, int *m) {
  V h = hatspace(p), q = v(fabsf(h.x), h.y, h.z); float R = sqrtf(h.x * h.x + h.z * h.z), a = atan2f(h.x, h.z), d = 9, b; *m = HAT;
  float w = c.hw * 1.04f;
  switch (c.hat) {
    case HT_WIZARD: {
      float y = h.y, bx = h.x - .16f * y * y, r = sqrtf(bx * bx + h.z * h.z);
      d = smax((r - (1.03f * w - .5f * y)) * .8f, y - 1.95f, .06f); d = fmaxf(d, -y); d += .018f * sinf(y * 9 + 2 * sinf(a * 2)) * ss(.2f, .6f, y);
      d = smin(d, (fabsf(y - .1f * sinf(a * 2 + .6f) + .02f) + .02f) * .8f + ss(1.52f, 1.6f, R) * .2f + fmaxf(R - 1.56f, 0) - .06f, .1f);
      b = fmaxf(r - (1.075f * w - .5f * y), fabsf(y - .17f) - .11f) * .8f; if (b < d) d = b, *m = HATB;
      break; }
    case HT_COWBOY: case HT_FEDORA: {
      int cow = c.hat == HT_COWBOY; float br = cow ? 1.72f : 1.42f, H = cow ? .95f : .8f;
      float by = h.y - (cow ? .2f * h.x * h.x : -.05f * h.z * fabsf(h.z) + .05f * h.x * h.x);
      d = smax(fabsf(by) - .045f, sqrtf(h.x * h.x + h.z * h.z * 1.12f) - br, .06f) * .75f;
      float cr = smax(sqrtf(h.x * h.x + h.z * h.z * .92f) - (1.0f * w - .16f * h.y), h.y - H, .22f); cr = smax(cr, -h.y, .02f);
      cr = smax(cr, -cap(h, v(0, H + .1f, -.7f), v(0, H + .04f, .75f), .17f, .2f), .16f);
      cr = smax(cr, -len(sub(q, v(.62f, H - .08f, .85f))) + .24f, .16f);
      d = smin(d, cr * .85f, .07f);
      b = fmaxf(sqrtf(h.x * h.x + h.z * h.z * .92f) - (1.03f * w - .16f * h.y), fabsf(h.y - .15f) - .09f) * .85f; if (b < d) d = b, *m = HATB;
      break; }
    case HT_TRICORN: {
      float k = .5f + .5f * cosf(3 * a), lift = (.12f + .52f * k) * ss(.95f, 1.45f, R), lim = 1.62f - .22f * k;
      d = smax((fabsf(h.y - lift) - .05f) * .55f, R - lim, .05f);
      float e = smax((fabsf(h.y - lift) - .075f) * .55f, fabsf(R - lim) - .055f, .03f);
      b = smax(R - (1.0f * w - .1f * h.y), h.y - .62f, .3f); b = fmaxf(b, -h.y); d = smin(d, b * .85f, .06f);
      if (e < d) d = e, *m = HATB;
      V s = rotx(sub(h, v(0, .37f, 1.32f)), -.35f); // doodshoofd
      b = smin(ell(s, v(.17f, .15f, .08f)), rbox(sub(s, v(0, -.13f, 0)), v(.085f, .07f, .06f), .03f), .05f); b = smax(b, -(len(sub(v(fabsf(s.x), s.y, s.z), v(.065f, -.01f, .08f))) - .045f), .02f); if (b < d) d = b, *m = TEETH;
      break; }
    case HT_CROWN: {
      float t = fabsf(fmodf(a * 7 / 6.2832f + 10.f, 1.f) - .5f) * 2; // 1 = punt
      R -= .1f * h.y; d = smax(fabsf(R - .76f) - .035f, h.y - (.14f + .34f * t), .03f); d = fmaxf(d, -.1f - h.y) * .6f; *m = HATB;
      b = fmaxf(fabsf(R - .76f) - .06f, fabsf(h.y + .03f) - .06f) - .015f; d = fminf(d, b * .9f);
      float k = roundf(a * 7 / 6.2832f + .0f) * 6.2832f / 7; V g = sub(h, v(sinf(k) * .84f, .08f, cosf(k) * .84f)); b = len(g) - .075f; if (b < d) d = b, *m = HAT;
      k = (floorf(a * 7 / 6.2832f) + .5f) * 6.2832f / 7; (void)k; k = roundf(a * 7 / 6.2832f) * 6.2832f / 7; g = sub(h, v(sinf(k) * .82f, .53f, cosf(k) * .82f)); b = len(g) - .065f; if (b < d) d = b, *m = HATB;
      break; }
    case HT_VIKING: {
      d = ell(sub(p, v(0, .32f, -.05f)), v(1.06f * c.hw, 1.06f, 1.06f)); d = smax(d, -h.y + .02f, .03f); d = smax(d, cranium(p) * -1 + .02f, .02f);
      b = fmaxf(fabsf(ell(sub(p, v(0, .32f, -.05f)), v(1.09f * c.hw, 1.09f, 1.09f))) - .035f, fabsf(h.y - .06f) - .1f) - .015f; if (b < d) d = b, *m = HATB;
      b = fmaxf(fabsf(ell(sub(p, v(0, .32f, -.05f)), v(1.09f * c.hw, 1.09f, 1.09f))) - .03f, fabsf(p.x) - .09f); b = fmaxf(b, -h.y); if (b < d) d = b, *m = HATB;
      V z = v(fabsf(p.x), p.y, p.z); float hn = smin(cap(z, v(.92f, .82f, -.05f), v(1.42f, .98f, -.05f), .23f, .17f), cap(z, v(1.42f, .98f, -.05f), v(1.6f, 1.62f, 0), .17f, .02f), .12f); hn += .008f * sinf(z.x * 22 + z.y * 22); if (hn < d) d = hn, *m = HORN;
      break; }
    case HT_KNIGHT: {
      V z = v(fabsf(p.x), p.y, p.z);
      d = ell(sub(p, v(0, .12f, -.04f)), v(1.09f * c.hw, 1.2f, 1.08f)); d = fabsf(d + .03f) - .04f; d = smax(d, -rbox(sub(p, v(0, -.12f, 1.0f)), v(.7f, .66f, .9f), .25f), .05f); d = fmaxf(d, -1.12f - p.y); *m = METAL;
      b = ell(sub(p, v(0, .12f, -.04f)), v(1.17f * c.hw, 1.29f, 1.2f)); b = smax(fabsf(b + .02f) - .035f, fabsf(p.y - .82f - .25f * (p.z - .8f)) - .2f, .04f); b = fmaxf(b, .1f - p.z);
      for (int i = 0; i < 3; i++) b = smax(b, -(cap(z, v(.12f + i * .17f, .74f, 1.3f - .13f * i), v(.12f + i * .17f, .92f, 1.15f - .13f * i), .035f, .035f)), .02f); if (b < d) d = b;
      b = ell(sub(z, v(1.09f * c.hw, .3f, .05f)), v(.09f, .17f, .17f)); if (b < d) d = b, *m = HATB;
      b = fmaxf(fabsf(p.x) - .04f, fabsf(len(sub(p, v(0, .12f, -.04f))) - 1.2f) - .06f); (void)b;
      b = 9; for (int i = 0; i < 5; i++) b = smin(b, ell(rotx(sub(p, v(0, 1.36f + .12f * sinf(i * .8f + .5f), .25f - i * .22f)), .5f), v(.15f, .34f, .2f)), .1f); b += .014f * sinf(p.z * 30 + p.y * 14); if (b * .8f < d) d = b * .8f, *m = HAT;
      break; }
  }
  return d;
}

// Dieren en monsters: een eigen hoofd in plaats van een mens
static float smile3(V p, float w, float y0, float z0) { float up = y0 + .5f * p.x * p.x; return fmaxf(fmaxf(fabsf(p.y - up) - .012f, fabsf(p.x) - w), z0 - p.z) * .8f; }
static float creature(V p, int *m) {
  V q = v(fabsf(p.x), p.y, p.z); float d, b; *m = SKIN; int k = c.kind;
  float neck = cap(p, v(0, -.6f, -.15f), v(0, -1.8f, -.2f), .42f, .5f);
  if (k == K_DRAGON || k == K_DINO) {
    int dino = k == K_DINO;
    d = ell(sub(p, v(0, .3f, -.12f)), v(.82f, .72f, .8f));
    d = smin(d, ell(sub(p, v(0, -.32f, .62f)), v(dino ? .68f : .56f, .4f, .66f)), .38f);
    d = smin(d, ell(sub(p, v(0, -.52f, .35f)), v(.6f, .36f, .66f)), .2f);
    d = smin(d, len(sub(q, v(.21f, -.1f, 1.1f))) - .13f, .14f); d = smax(d, -(ell(sub(q, v(.23f, -.07f, 1.24f)), v(.055f, .045f, .09f))), .04f);
    d = smin(d, neck, .22f);
    d = smin(d, ell(rotz(sub(q, v(.4f, .66f, .5f)), .25f), v(.3f, .09f, .2f)), .1f);
    d += .006f * sinf(p.x * 26) * sinf(p.y * 26 + p.z * 14) * ss(-.1f, .4f, p.y);
    d = smax(d, -smile3(p, .56f, -.52f, .25f), .05f);
    d = smax(d, -(len(sub(q, v(.55f, -.36f, .75f))) - .03f), .06f);
    if (!dino) {
      b = smin(cap(q, v(.42f, .82f, -.15f), v(.68f, 1.25f, -.35f), .18f, .13f), cap(q, v(.68f, 1.25f, -.35f), v(.72f, 1.72f, -.25f), .13f, .015f), .1f) + .008f * sinf(p.y * 30); if (b < d) d = b, *m = HORN;
      b = ell(rotz(roty(sub(q, v(1.0f, .22f, -.2f)), .3f), -.45f), v(.42f, .2f, .06f)) + .012f * sinf(q.y * 30 + q.x * 12); if (b < d) d = b, *m = HATB;
      for (int i = 0; i < 3; i++) { b = cap(p, v(0, .98f - .0f * i, .32f - i * .32f), v(0, 1.32f, .22f - i * .36f), .11f, .015f); if (b < d) d = b, *m = HATB; }
    } else {
      for (int i = 0; i < 4; i++) { V s = sub(p, v(0, .98f + .06f * (i == 1 || i == 2), .42f - i * .3f)); b = fmaxf(ell(s, v(.12f, .3f, .17f)), -.2f - s.y); if (b < d) d = b, *m = HATB; }
    }
    for (int i = 0; i < (dino ? 5 : 1); i++) { float x = dino ? .06f + i * .11f : .36f; float y = -.52f + .5f * x * x, z = .62f + sqrtf(fmaxf(1 - x * x / (dino ? .46f : .32f), 0)) * .63f; b = cap(q, v(x, y + .01f, z - .05f), v(x, y - (dino ? .1f : .16f), z - .02f), .05f, .012f); if (b < d) d = b, *m = TEETH; }
  } else if (k == K_CYCLOPS) {
    d = ell(sub(p, v(0, -.02f, -.05f)), v(1.0f, 1.08f, .88f)); d = smin(d, ell(sub(p, v(0, -.55f, .1f)), v(.86f, .55f, .76f)), .2f); d = smin(d, neck, .2f);
    float fu = .035f * sinf(p.x * 15 + 3 * sinf(p.y * 7)) * sinf(p.y * 13 + 2 * sinf(p.x * 6)) + .012f * strands(p, 40); d += fu * ss(.3f, .75f, len(sub(p, v(0, .15f, .85f)))) * ss(.15f, .35f, len(sub(p, v(0, -.55f, .8f))));
    float up = -.5f + .55f * p.x * p.x, dn = up - .27f * sqrtf(fmaxf(1 - p.x * p.x / .2f, 0)), mo = smax(fmaxf(p.y - up, dn - p.y), fabsf(p.x) - .44f, .05f) * .6f;
    d = smax(d, -fmaxf(mo, .3f - p.z), .05f);
    b = smax(ell(sub(p, v(0, -.45f, .1f)), v(.75f, .6f, .7f)), mo - .02f, .02f); b = smax(b, p.y - up + 0.f, .02f); (void)b;
    for (int i = 0; i < 2; i++) { float x = .13f + i * .17f, y = -.5f + .55f * x * x; b = cap(q, v(x, y, .76f - .1f * i), v(x, y - .1f, .77f - .1f * i), .06f, .02f); if (b < d) d = b, *m = TEETH; }
    b = ell(sub(p, v(0, -.74f, .5f)), v(.26f, .1f, .24f)); if (b < d) d = b, *m = TONGUE;
    b = smin(cap(q, v(.55f, .85f, -.05f), v(.9f, 1.15f, -.05f), .2f, .14f), cap(q, v(.9f, 1.15f, -.05f), v(.85f, 1.6f, .02f), .14f, .015f), .1f) + .008f * sinf(p.y * 30); if (b < d) d = b, *m = HORN;
  } else if (k == K_ALIEN) {
    d = ell(sub(p, v(0, .36f, -.08f)), v(1.08f, .92f, .92f)); d = smin(d, ell(sub(p, v(0, -.45f, .08f)), v(.52f, .56f, .62f)), .5f);
    d = smin(d, cap(p, v(0, -.6f, -.12f), v(0, -1.8f, -.2f), .2f, .3f), .16f);
    d = smax(d, -(len(sub(q, v(.055f, -.3f, .8f))) - .022f), .03f); d = smax(d, -smile3(p, .22f, -.6f, .2f), .04f);
    d = smin(d, ell(rotz(sub(q, v(.43f, .06f, .62f)), .5f), v(.4f, .3f, .2f)), .08f);
    b = ell(rotz(sub(q, v(.43f, .06f, .7f)), .5f), v(.345f, .235f, .185f)); if (b < d) d = b, *m = VISOR;
    b = smin(cap(q, v(.35f, 1.1f, 0), v(.5f, 1.45f, .05f), .05f, .04f), cap(q, v(.5f, 1.45f, .05f), v(.68f, 1.58f, .1f), .04f, .04f), .04f); d = smin(d, b, .1f);
    b = len(sub(q, v(.72f, 1.62f, .1f))) - .125f; if (b < d) d = b, *m = GLOW;
  } else { // wolf
    float fu = .02f * sinf(p.x * 26 + 3 * sinf(p.y * 6)) + .012f * strands(p, 34);
    d = ell(sub(p, v(0, .2f, -.1f)), v(.85f, .86f, .82f));
    float ck = 9; for (int i = 0; i < 4; i++) ck = smin(ck, cap(q, v(.62f, .12f - i * .24f, .05f), v(1.16f - .1f * i, -.1f - i * .3f, -.02f), .27f, .02f), .08f);
    d = smin(d, ck, .12f); d = smin(d, neck, .2f); d = smin(d, ell(sub(p, v(0, -.6f, .2f)), v(.55f, .45f, .55f)), .2f);
    for (int i = -1; i < 2; i++) d = smin(d, cap(p, v(i * .2f, .95f, .35f), v(i * .34f + .06f, 1.32f - .08f * i * i, .42f), .2f, .02f), .1f);
    d += fu * (1 - .8f * ss(.5f, .9f, p.z));
    d = smin(d, ell(sub(p, v(0, -.27f, .72f)), v(.38f, .28f, .5f)), .16f);
    d = smin(d, ell(rotz(sub(q, v(.36f, .5f, .62f)), .3f), v(.26f, .075f, .16f)), .1f);
    d = smin(d, smax(cap(q, v(.6f, .8f, -.1f), v(.86f, 1.5f, -.05f), .3f, .03f), -cap(q, v(.6f, .85f, .2f), v(.82f, 1.36f, .1f), .17f, .02f), .05f), .06f);
    d = smax(d, -smile3(p, .42f, -.42f, .4f), .05f);
    b = ell(sub(p, v(0, -.1f, 1.2f)), v(.17f, .12f, .1f)); if (b < d) d = b, *m = DARK;
    b = cap(q, v(.2f, -.41f, 1.02f), v(.2f, -.58f, 1.03f), .05f, .012f); if (b < d) d = b, *m = TEETH;
  }
  if (k != K_ALIEN) { // ogen met oogleden
    V le = sub(q, EC); if (k == K_CYCLOPS) le.x = p.x; float s = ER / .24f, r = len(le);
    float op = .13f * s, cut = fminf(op - (k == K_CYCLOPS ? 0 : .28f) * (k == K_WOLF || k == K_DRAGON ? -le.x * .6f : 0) - le.y - .5f * le.x * le.x / s, le.y + .15f * s - .3f * le.x * le.x / s);
    b = smax(r - ER * 1.1f, cut * .85f, .03f); if (b < d) { *m = SKIN; } d = smin(d, b, .05f);
    b = r - ER; if (b < d) d = b, *m = EYE;
  }
  return d;
}
static float robot(V p, int *m) {
  V q = v(fabsf(p.x), p.y, p.z); *m = METAL;
  float d = rbox(sub(p, v(0, .08f, 0)), v(.95f, .92f, .8f), .38f), b;
  d = smax(d, -rbox(sub(p, v(0, .08f, .95f)), v(.74f, .56f, .28f), .24f), .05f);
  b = rbox(sub(p, v(0, .08f, .58f)), v(.74f, .56f, .12f), .1f); if (b < d) d = b, *m = VISOR;
  b = ell(sub(q, v(.33f, .16f, .72f)), v(.16f, .2f, .06f)); if (b < d) d = b, *m = GLOW;
  { float up = -.24f + .55f * p.x * p.x; b = fmaxf(fabsf(p.y - up) - .028f, fmaxf(fabsf(p.x) - .27f, fabsf(p.z - .7f) - .04f)) - .012f; if (b < d) d = b, *m = GLOW; }
  b = smin(cap(q, v(.9f, .08f, 0), v(1.16f, .08f, 0), .25f, .18f), len(sub(q, v(1.16f, .08f, 0))) - .15f, .05f); if (b < d) d = b, *m = CLOTH2;
  b = cap(p, v(0, .9f, 0), v(0, 1.32f, 0), .045f, .035f); if (b < d) d = b, *m = METAL;
  b = len(sub(p, v(0, 1.4f, 0))) - .12f; if (b < d) d = b, *m = GLOW;
  b = fmaxf(sqrtf(p.x * p.x + p.z * p.z) - .32f - .03f * sinf(p.y * 40), fabsf(p.y + 1.1f) - .4f); if (b < d) d = b * .8f, *m = CLOTH;
  return d;
}
static float map(V p, int *m) {
  float d, b, s2; *m = SKIN;
  if (c.mask == 4) d = robot(p, m);
  else if (c.kind) { float bound = len(sub(p, v(0, -.1f, 0))) - 2.6f; if (bound > .6f) { *m = CLOTH; return bound; } d = creature(p, m); }
  else {
    float bound = len(sub(p, v(0, c.hat ? .2f : -.1f, 0))) - (c.hat ? 2.7f : 2.4f); if (bound > .6f) { *m = CLOTH; return bound; }
    d = skin(p, 1); float sk = d;
    V q = v(fabsf(p.x), p.y, p.z);
    b = len(sub(q, v(.35f, .1f, .65f))) - .24f; if (b < d) d = b, *m = EYE;
    if (c.mouth == M_OPEN || c.mouth == M_KID) {
      float up, mm = mouth2d(p, &up);
      b = smax(ell(sub(p, v(0, -.42f * c.jl, .1f)), v(.6f, .5f, .72f)), fmaxf(fabsf(p.y - up + .03f) - .045f, mm - .02f), .02f); if (b < d) d = b, *m = TEETH;
      b = ell(sub(p, v(0, up - .27f, .62f)), v(.2f, .1f, .18f)); if (b < d && mm < .02f) d = b, *m = TONGUE;
    }
    // wenkbrauwen
    if (c.mask != 2 && c.mask < 7) {
      float lift = c.mask == 1 ? .1f : 0, w = .055f * c.brow, t = c.browtilt; V a = v(.17f, .43f + lift + t, .95f), e1 = v(.37f, .51f + lift, .9f), e2 = v(.6f, .4f + lift - t * .4f, .7f);
      b = smin(cap(q, a, e1, w, w * 1.05f), cap(q, e1, e2, w * 1.05f, w * .45f), .04f) + .004f * sinf((q.x * .8f + p.y) * 62); if (b < d) d = b, *m = BROW;
    }
    if (c.hat) { int hm; b = hat(p, &hm); if (b < d) d = b, *m = hm; }
    if (c.fx & FANGS) { b = cap(q, v(.17f, -.5f * c.jl, .84f), v(.165f, -.66f * c.jl, .87f), .042f, .01f); if (b < d) d = b, *m = TEETH; }
    if (c.fx & PATCH) { V g = sub(p, v(.36f, .1f, .93f)); b = smax(ell(g, v(.29f, .26f, .14f)), -ell(sub(g, v(0, 0, -.12f)), v(.25f, .22f, .14f)), .02f); float st = smax(cranium(p) - .05f, fabsf(p.y - .12f - .42f * (.36f - p.x)) - .035f, .02f); b = fminf(b, st); if (b < d) d = b, *m = DARK; }
    if (c.mask != 2 && c.mask != 3 && c.mask < 7) { b = hair(p); if (c.hat) { V h = hatspace(p); b = smax(b, h.y - .03f, .03f); if (c.hat == HT_CROWN) b = hair(p); if (c.hat == HT_KNIGHT) b = 9; } if (b < d) d = b, *m = HAIR; }
    b = beard(p); if (b < d) d = b, *m = BEARD;
    b = glasses(p); if (b < d) d = b, *m = GLASS;
    if (c.mask) {
      b = maskshell(p, sk); if (b < d) d = b, *m = MASK;
      if (c.mask == 3) { b = fabsf(ell(sub(p, v(0, .12f, -.03f)), v(1.13f * c.hw, 1.25f, 1.11f))) - .008f; }
      if (c.mask == 5) { b = ell(sub(p, v(0, .7f, .98f)), v(.13f, .16f, .09f)); if (b < d) d = b, *m = GEM; }
      if (c.mask == 6) { V g = rotx(sub(q, v(.33f, .74f, .84f)), .55f); b = ell(sub(g, v(0, 0, .03f)), v(.245f, .245f, .085f)); if (b < d) d = b, *m = VISOR; }
    }
    if (c.extra == 1) { b = torY(rotx(sub(q, v(1.0f * c.hw, -.42f, .02f)), 1.57f), .1f, .028f); if (b < d) d = b, *m = GEM; } // oorringen
    if (c.extra == 2) for (int i = -1; i < 2; i++) { V l = rotz(sub(p, v(i * .42f + .06f, 1.12f - .12f * i * i, .6f)), i * .5f); b = ell(l, v(.13f, .24f, .06f)); if (b < d) d = b, *m = GEM; } // bladeren
  }
  b = cloth(p, &s2); if (b < d) d = b, *m = CLOTH; if (s2 < d) d = s2, *m = CLOTH2;
  if (c.cloth == C_HERO) { V e = sub(p, v(0, -1.9f, .56f)); e = rotx(e, .35f); b = fmaxf(sqrtf(e.x * e.x + e.y * e.y) - .24f, fabsf(e.z) - .05f) - .02f; if (b < d) d = b, *m = GEM; }
  return d;
}
static V normal(V p) { int m; const float e = .0022f; V a = v(e, -e, -e), b = v(-e, -e, e), f = v(-e, e, -e), g = v(e, e, e);
  return norm(add(add(mul(a, map(add(p, a), &m)), mul(b, map(add(p, b), &m))), add(mul(f, map(add(p, f), &m)), mul(g, map(add(p, g), &m))))); }
static float shadow(V o, V d, float k) { float r = 1, t = .05f; int m; for (int i = 0; i < 26 && t < 3; i++) { float h = map(add(o, mul(d, t)), &m); r = fminf(r, k * h / t); if (r < -.2f) break; t += cl(h, .03f, .25f); } r = cl(r * .5f + .5f, 0, 1); return r * r * (3 - 2 * r); }
static float ao(V p, V n) { float o = 0, s = 1; int m; for (int i = 1; i < 6; i++) { float h = .055f * i * i * .55f; o += (h - map(add(p, mul(n, h)), &m)) * s; s *= .7f; } return cl(1 - 1.15f * o, 0, 1); }

static V env(V d) { float t = .5f + .5f * d.y; V e = mix(v(.34f, .31f, .33f), v(1.0f, 1.02f, 1.1f), t); float box = ss(.72f, .84f, dot(d, norm(v(-.55f, .55f, .65f)))); return add(e, mul(v(1, .97f, .92f), 3.2f * box)); }
static V render(V ro, V rd, float sx, float sy) {
  float t = 0; int m = 0, hit = 0; V p = ro;
  t = 5.2f; for (int i = 0; i < 130; i++) { p = add(ro, mul(rd, t)); float h = map(p, &m); if (h < .0011f) { hit = 1; break; } t += h * .75f; if (t > 13) break; }
  V bg = hex(c.bg); float r2 = (sx + .35f) * (sx + .35f) + (sy - .45f) * (sy - .45f); V back = mix(mul(add(bg, v(.05f, .05f, .05f)), 1.45f), mul(bg, .42f), ss(0, 1.9f, sqrtf(r2)));
  if (!hit) return back;
  V n = normal(p), l1 = norm(v(-.55f, .75f, .8f)), l2 = norm(v(.95f, .15f, .45f)), l3 = norm(v(.55f, .65f, -.85f)), l4 = norm(v(-.8f, .3f, -.75f)), vd = mul(rd, -1);
  V al = v(.5f, .5f, .5f), em = v(0, 0, 0); float rough = .5f, spec = .04f, sss = 0, coat = 0, metal = 0;
  V q = v(fabsf(p.x), p.y, p.z);
  switch (m) {
    case SKIN: if (c.kind) { // lichtere snuit en buik
      al = hex(c.skin); V be = hex(c.browc); float k = 0; rough = .5f; sss = .5f; coat = .15f;
      if (c.kind == K_DRAGON || c.kind == K_DINO) { k = ss(-.45f, -.6f, p.y - .5f * p.x * p.x); al = mul(al, .85f + .25f * ss(-.5f, .5f, sinf(p.x * 13) * sinf(p.y * 13 + p.z * 7))); }
      if (c.kind == K_CYCLOPS) { k = 0; if (p.z > .3f && p.y < -.5f + .55f * p.x * p.x && len(v(p.x * .62f, p.y + .6f, 0)) < .26f && n.z < .4f) al = v(.1f, .012f, .02f); }
      if (c.kind == K_WOLF) k = fmaxf(ss(.5f, .8f, p.z) * ss(.05f, -.15f, p.y), ss(-.3f, -.6f, p.y) * ss(.65f, .4f, q.x) * ss(.1f, .3f, p.z));
      al = mix(al, be, k); break; }
      {
      al = hex(c.skin); sss = 1; rough = .46f; coat = .1f; float up, mm = mouth2d(p, &up);
      V red = v(al.x * 1.02f, al.y * .62f, al.z * .55f); float bl = 0;
      bl += .55f * expf(-10 * powf(len(sub(q, v(.48f, -.24f, .72f))), 2)); bl += .5f * expf(-22 * powf(len(sub(p, v(0, -.18f, 1.12f))), 2)); bl += .5f * expf(-14 * powf(len(sub(q, v(.98f * c.hw, 0, 0))), 2));
      al = mix(al, red, cl(bl, 0, .7f));
      if (p.z > .4f) {
        V lip = mix(red, v(al.x * .75f, al.y * .32f, al.z * .33f), .75f);
        if ((c.mouth == M_OPEN || c.mouth == M_KID)) { if (mm < -.004f) al = v(.12f, .015f, .018f), sss = 0; else al = mix(al, lip, ss(.06f, .02f, mm) * .75f); }
        else { float dy = p.y - up; al = mix(al, lip, ss(.13f, .09f, fabsf(p.y - up + .05f) + .28f * fabsf(p.x)) * .7f); if (fabsf(dy) < .016f && fabsf(p.x) < .33f) al = mul(lip, .45f); }
        if (c.fx & STITCH) { // hechtingen op het voorhoofd en de wang, en donkere randen om de ogen
          al = mix(al, mul(v(.35f, .2f, .3f), .8f), .5f * expf(-26 * powf(len(sub(q, v(.36f, -.02f, .9f))) - .12f, 2)) * (p.y < .3f));
          V z = rotz(sub(p, v(-.3f, .72f, 0)), .25f); float s = fabsf(z.x) < .27f ? fminf(fabsf(z.y), fabsf(z.y) < .075f ? fabsf(fmodf(z.x + 9, .11f) - .055f) : 9) : 9; z = rotz(sub(p, v(.55f, -.42f, 0)), .9f); float s2 = fabsf(z.x) < .17f ? fminf(fabsf(z.y), fabsf(z.y) < .06f ? fabsf(fmodf(z.x + 9, .1f) - .05f) : 9) : 9;
          al = mix(al, v(.06f, .02f, .03f), ss(.02f, .008f, fminf(s, s2))); }
      }
      break; }
    case EYE: {
      V ec = v(p.x > 0 ? EC.x : -EC.x, EC.y, EC.z), e = norm(sub(p, ec)), look = norm(v(EC.x == 0 ? 0 : p.x > 0 ? -.05f : .05f, .0f, 1)); int slit = c.kind == K_DRAGON || c.kind == K_DINO; float a = acosf(cl(dot(e, look), -1, 1));
      al = v(.8f, .79f, .78f); V ir = hex(c.iris); float R = kid ? .58f : .5f;
      if (a < R) { float ang = atan2f(e.y, e.x); al = mix(mul(ir, 1.25f), mul(ir, .45f), ss(R * .55f, R, a)); al = mul(al, .85f + .3f * (.5f + .5f * sinf(ang * 17)) * ss(R * .4f, R * .8f, a)); al = mul(al, 1 + .7f * ss(.1f, -.4f, e.y)); }
      if (slit) { float sx = e.x / .09f, sy = e.y / .42f; al = mix(v(.006f, .006f, .008f), al, ss(.9f, 1.1f, sqrtf(sx * sx + sy * sy))); } else
      al = mix(v(.006f, .006f, .008f), al, ss(R * .46f, R * .52f, a)); al = mix(al, v(.02f, .02f, .025f), ss(R * .9f, R, a) * ss(R * 1.09f, R, a) * .85f);
      al = mul(al, mixf(.45f, 1, ss(.24f, .02f, (p.y - EC.y) * .24f / ER))); // schaduw van het ooglid
      rough = .08f; coat = 1; if (dot(e, norm(v(-.22f, .26f, 1))) > .9935f) em = v(2.2f, 2.2f, 2.2f); if (dot(e, norm(v(.17f, -.2f, 1))) > .9982f) em = v(.8f, .8f, .8f);
      break; }
    case HAIR: al = hex(c.hairc); rough = .42f; spec = .07f; if (c.hair == H_FLAME) { float h = ss(.6f, 1.9f, p.y); al = mix(hex(c.hairc), hex(0xFFD23F), h); em = mul(al, .35f); } break;
    case BROW: al = hex(c.browc); rough = .6f; break;
    case BEARD: al = hex(c.beardc); rough = .5f; break;
    case TEETH: al = v(.9f, .88f, .83f); rough = .2f; coat = .4f; break;
    case TONGUE: al = v(.62f, .13f, .14f); rough = .35f; break;
    case GLASS: al = hex(c.glassc); rough = .16f; coat = .8f; break;
    case CLOTH: al = hex(c.c1); rough = .75f; sss = .15f; break;
    case CLOTH2: al = hex(c.c2); if (c.cloth == C_VAMP && p.y > -1.55f && sqrtf(p.x * p.x + (p.z + .1f) * (p.z + .1f)) < .72f + .42f * (p.y + 1.5f)) al = hex(0xB3141F); rough = .7f; sss = .15f; if (c.cloth == C_BOW && p.y < -1.45f && q.x < .34f && p.z > .54f) al = hex(c.maskc); break;
    case METAL: al = hex(c.hat == HT_KNIGHT ? c.hatc2 : c.skin); metal = .85f; rough = .28f; break;
    case MASK: al = hex(c.maskc); rough = .32f; coat = .35f; break;
    case HAT: al = hex(c.hatc); rough = c.hat == HT_CROWN ? .15f : .7f; coat = c.hat == HT_CROWN; if (c.hat == HT_WIZARD) { V h = hatspace(p); float a = atan2f(h.x, h.z) * 2.2f, y = h.y * 2.6f, ix = roundf(a + .5f * fmodf(roundf(y) + 8, 2)) , fx = a + .5f * fmodf(roundf(y) + 8, 2) - ix, fy = y - roundf(y), t = atan2f(fx, fy), rr = sqrtf(fx * fx + fy * fy), k = fabsf(fmodf(t + 6.2832f, 1.2566f) - .6283f) / .6283f; if (h.y > .4f && rr < .13f + .14f * k * k) al = hex(c.hatc2), em = mul(al, .25f); } break;
    case HATB: al = hex(c.hatc2); rough = .35f; coat = .4f; if (c.hat == HT_CROWN || c.hat == HT_VIKING || c.hat == HT_TRICORN || c.hat == HT_KNIGHT) metal = .6f, rough = .25f; break;
    case HORN: al = mix(hex(0xE9DCC0), hex(0x8A6E4E), ss(.5f, 1.0f, .5f + .5f * sinf(p.y * 30)) * .35f); rough = .35f; coat = .3f; break;
    case DARK: al = v(.02f, .018f, .02f); rough = .25f; coat = .7f; break;
    case GLOW: al = hex(c.iris); em = mul(al, 1.7f); break;
    case VISOR: al = v(.02f, .03f, .05f); if (c.kind == K_ALIEN && len(sub(q, v(.33f, .2f, .86f))) < .075f) em = v(1.6f, 1.6f, 1.6f); rough = .08f; coat = 1; break;
    case GEM: {
      al = hex(c.maskc ? 0xFFC933 : 0xE9B949); rough = .2f; coat = .8f; metal = .3f; if (c.extra == 2 && p.y > .6f) al = hex(0x7CC242), metal = 0;
      if (c.cloth == C_HERO && p.y < -1.5f) { V e = rotx(sub(p, v(0, -1.9f, .56f)), .35f); float a = atan2f(e.x, e.y), r = sqrtf(e.x * e.x + e.y * e.y), k = 0; int shape = c.extra % 10 == 0 ? (int)(c.bg % 4) : c.extra;
          if (shape == 0) { float s = fmodf(a + 6.2832f, 1.2566f) - .6283f; k = ss(.012f, 0, r * cosf(s) * 1.0f - .075f - .09f * (1 - fabsf(s) / .6283f) * 0 - .0f + (fabsf(s) - .3f) * -.16f); }
          else if (shape == 1) { float b = fminf(fabsf(e.x + .3f * e.y - .03f) + (e.y < 0 ? 9 : 0), fabsf(e.x + .3f * e.y + .03f) + (e.y > .02f ? 9 : 0)); k = (b < .055f - .12f * fabsf(e.y) * .6f && fabsf(e.y) < .19f) ? 1 : 0; }
          else if (shape == 2) k = fabsf(r - .12f) < .035f || r < .045f; else k = fabsf(e.x) + fabsf(e.y) < .15f; al = mix(al, hex(c.c1), cl(k, 0, 1)); }
      if (c.mask == 5 && p.y > .4f) al = hex(c.iris), em = mul(al, .3f); break; }
  }
  V o = add(p, mul(n, .012f)); float a = ao(p, n), s1 = shadow(o, l1, 5), s2 = shadow(o, l2, 4);
  float d1 = dot(n, l1), d2 = dot(n, l2), d3 = cl(dot(n, l3), 0, 1), d4 = cl(dot(n, l4), 0, 1), fr = powf(1 - cl(dot(n, vd), 0, 1), 5);
  V L = v(0, 0, 0);
  // huid: licht loopt zacht en iets rood door de schaduwrand
  V w1 = v(cl((d1 + .42f * sss) / (1 + .42f * sss), 0, 1), cl((d1 + .16f * sss) / (1 + .16f * sss), 0, 1), cl((d1 + .1f * sss) / (1 + .1f * sss), 0, 1));
  V sh = v(mixf(s1, 1, .2f * sss), mixf(s1, 1, .05f * sss), mixf(s1, 1, .03f * sss));
  L = add(L, had(had(w1, sh), v(2.35f, 2.18f, 2.0f)));
  L = add(L, mul(v(.5f, .62f, .85f), cl(d2 * .75f + .25f, 0, 1) * mixf(s2, 1, .3f)));
  L = add(L, mul(mix(v(.4f, .34f, .33f), v(.72f, .76f, .86f), .5f + .5f * n.y), a * .62f));
  L = add(L, mul(bg, .35f * a * (.6f - .4f * n.y)));
  V col = had(al, mul(L, .62f * (1 - metal))); col = mul(col, mixf(.55f, 1, a));
  // glans
  V ls[2] = {l1, l2}; float in[2] = {2.4f * s1, .7f * s2};
  for (int i = 0; i < 2; i++) { V h = norm(add(ls[i], vd)); float nh = cl(dot(n, h), 0, 1), nl = cl(dot(n, ls[i]), 0, 1), al2 = rough * rough; al2 *= al2; float dd = nh * nh * (al2 - 1) + 1; float D = al2 / (3.1416f * dd * dd + 1e-6f); V f = mix(v(spec, spec, spec), al, metal); col = add(col, mul(f, fminf(D, 14) * nl * in[i] * .28f)); }
  V rf = sub(rd, mul(n, 2 * dot(rd, n))); V e = env(rf); float k = (spec + (1 - spec) * fr) * mixf(.25f, 1, coat) * (1 - rough * .6f) * a; col = add(col, mul(e, k * (coat > 0 ? .8f : .3f))); if (metal > 0) col = add(col, had(had(al, e), v(metal * .75f * a, metal * .75f * a, metal * .75f * a)));
  float rim = (d3 * 1.0f + d4 * .7f) * powf(1 - cl(dot(n, vd), 0, 1), 2.2f); col = add(col, mul(had(mix(al, v(1, 1, 1), .35f), v(1.0f, .97f, .95f)), rim * 1.5f * a));
  col = add(col, em); return col;
}
static float tone(float x) { x *= .92f; x = x * (2.51f * x + .03f) / (x * (2.43f * x + .59f) + .14f); return powf(cl(x, 0, 1), 1 / 2.2f); }
int main(int n, char **a) {
  int id = atoi(a[1]), S = atoi(a[2]), N = atoi(a[3]), total = sizeof chars / sizeof *chars; if (id < 0 || id >= total) { printf("%d\n", total); return 0; }
  c = chars[id]; kid = c.age < .2f; if (c.zoom == 0) c.zoom = 1;
  if (c.kind == K_DRAGON || c.kind == K_DINO) EC = v(.4f, .36f, .42f), ER = .27f;
  if (c.kind == K_CYCLOPS) EC = v(0, .2f, .5f), ER = .42f;
  if (c.kind == K_WOLF) EC = v(.34f, .2f, .56f), ER = .2f;
  unsigned char *img = malloc(S * S * 3);
#pragma omp parallel for schedule(dynamic, 4)
  for (int y = 0; y < S; y++) for (int x = 0; x < S; x++) { V sum = v(0, 0, 0);
      for (int s = 0; s < N * N; s++) { float sx = ((x + (s % N + .5f) / N) / S * 2 - 1), sy = 1 - (y + (s / N + .5f) / N) / S * 2; V ro = v(0, .12f, 9.2f), rd = norm(v(sx * 2.0f * c.zoom, sy * 2.0f * c.zoom - .2f + c.up, -9.2f)); V col = render(ro, rd, sx, sy); sum = add(sum, v(tone(col.x), tone(col.y), tone(col.z))); }
      unsigned char *o = img + (y * S + x) * 3; o[0] = cl(sum.x / (N * N), 0, 1) * 255; o[1] = cl(sum.y / (N * N), 0, 1) * 255; o[2] = cl(sum.z / (N * N), 0, 1) * 255; }
  FILE *f = fopen(a[4], "wb"); fprintf(f, "P6\n%d %d\n255\n", S, S); fwrite(img, 1, S * S * 3, f); fclose(f); return 0; }
