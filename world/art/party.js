/* ============================================================
   Whale World — where each picture is in party.png: the 2027 and the
   lights of New Year, see world/party.js. The same lists as in town.js,
   and these come on top of them.

   Made by tools/world-art.js. Don't change it by hand: change the
   drawing (tools/world-party.js) and run the tool again.
   ============================================================ */

(function (root, art) {
    if (typeof module === 'object' && module.exports) module.exports = art;
    else root.PartyArt = art;
})(typeof globalThis !== 'undefined' ? globalThis : this, {
    sheets: ['party'],
    at: {
        'pineLights': [1, 1, 62, 153, 21, 0, 2],
        'pineLights.1': [64, 1, 62, 153, 21, 0, 2],
        'pineLights.2': [127, 1, 62, 153, 21, 0, 2],
        'year': [190, 1, 340, 124, 0, 7, 2],
        'year.lit': [1, 155, 338, 120, 1, 8, 2],
        'year.1': [340, 155, 316, 102, 11, 24, 2],
        'year.2': [1, 276, 316, 102, 11, 24, 2],
        'archLights': [318, 276, 343, 94, 16, 113, 2],
        'archLights.1': [1, 379, 343, 94, 16, 113, 2],
        'archLights.2': [345, 379, 343, 94, 16, 113, 2],
        'fountainLights': [1, 474, 312, 94, 23, 147, 2],
        'fountainLights.1': [314, 474, 312, 94, 23, 147, 2],
        'fountainLights.2': [1, 569, 312, 94, 23, 147, 2],
        'gableLights': [531, 1, 154, 92, 27, 137, 2],
        'gableLights.1': [314, 569, 154, 92, 27, 137, 2],
        'gableLights.2': [469, 569, 154, 92, 27, 137, 2],
        'boatLights': [1, 664, 216, 81, 22, 27, 2],
        'boatLights.1': [218, 664, 216, 81, 22, 27, 2],
        'boatLights.2': [435, 664, 216, 81, 22, 27, 2],
        'treeLights': [627, 474, 128, 64, 5, 39, 2],
        'treeLights.1': [624, 569, 128, 64, 5, 39, 2],
        'treeLights.2': [1, 746, 128, 64, 5, 39, 2],
        'laneLights': [130, 746, 181, 38, 1, 1, 2],
        'laneLights.1': [312, 746, 181, 38, 1, 1, 2],
        'laneLights.2': [494, 746, 181, 38, 1, 1, 2],
        'topiaryLights': [627, 539, 34, 22, 6, 19, 2],
        'topiaryLights.1': [662, 539, 34, 22, 6, 19, 2],
        'topiaryLights.2': [697, 539, 34, 22, 6, 19, 2],
        'swags': [130, 785, 142, 21, 0, 0, 2],
        'swags.1': [312, 785, 142, 21, 0, 0, 2],
        'swags.2': [494, 785, 142, 21, 0, 0, 2],
        'year.snow': [318, 371, 336, 7, 2, 102, 2],
        'stallLights': [340, 258, 139, 5, 11, 55, 2],
        'stallLights.1': [340, 264, 139, 5, 11, 55, 2],
        'stallLights.2': [340, 270, 139, 5, 11, 55, 2]
    },
    size: {
        'year': [340, 131],
        'treeLights': [140, 173],
        'pineLights': [100, 181],
        'topiaryLights': [46, 89],
        'fountainLights': [356, 272],
        'gableLights': [206, 415],
        'archLights': [372, 408],
        'stallLights': [150, 141],
        'boatLights': [252, 176],
        'swags': [142, 24],
        'laneLights': [184, 50]
    },
    solids: {
        'year': [['box', 0, 0, 340, 18, 0, 14], ['box', 15, -6, 64, 8, 16, 110], ['box', 97, -6, 64, 8, 16, 110], ['box', 179, -6, 64, 8, 16, 110], ['box', 261, -6, 64, 8, 16, 110]]
    },
    moves: {
        'year': {n: 3, ms: 700, lit: 1},
        'treeLights': {n: 3, ms: 700, lit: 1, swap: 1},
        'pineLights': {n: 3, ms: 700, lit: 1, swap: 1},
        'topiaryLights': {n: 3, ms: 700, lit: 1, swap: 1},
        'fountainLights': {n: 3, ms: 700, lit: 1, swap: 1},
        'gableLights': {n: 3, ms: 700, lit: 1, swap: 1},
        'archLights': {n: 3, ms: 700, lit: 1, swap: 1},
        'stallLights': {n: 3, ms: 700, lit: 1, swap: 1},
        'boatLights': {n: 3, ms: 700, lit: 1, swap: 1},
        'swags': {n: 3, ms: 700, lit: 1, swap: 1},
        'laneLights': {n: 3, ms: 700, lit: 1, swap: 1}
    },
    sway: {
        'treeLights': 135,
        'pineLights': 163
    }
});
