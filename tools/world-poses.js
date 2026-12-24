/* ============================================================
   Build world/whale-poses.js — the six steps of the walk.

       node tools/world-poses.js

   Sliding a cut-out leg looks stiff, so every step has its own
   drawing of the two legs and the two arms. A drawing has no
   colours: it is an outline, plus marks that say which spot of
   the standing whale goes where (the heel, the toes, the knee),
   and lines across it (a hem, a cuff). From those this tool works
   out, for every spot of the drawing, which spot of the standing
   whale to copy. So all whales walk alike, each with its own skin,
   clothes and details.

   An outline spot always copies an outline spot, and an inner spot
   an inner one. That keeps every outline closed on every whale.

   All numbers are art pixels on the 100 x 100 picture.
   ============================================================ */

'use strict';

const fs = require('fs');
const path = require('path');
const rowsOf = require('./world-parts.js').rows;

const N = 100;

/* ---------- the standing whale ----------
   Rows from `top` down, each "from-to". A row can be repeated: 38-49*3 */
const STANDING = {
    /* above the crotch (row 83) the two legs share the hips: the near one has columns up to 49 */
    nearLeg: { top: 74, rows: '38-49*10 38-48*2 37-47*2 37-46*6 36-45 35-45 35-46 34-47*3' },
    farLeg: { top: 74, rows: '50-61*5 50-62*5 51-62 52-62*2 53-61*2 52-60*5 52-61 53-62 53-63 52-64*3' },
    /* the near arm hides the body down to the armpit (row 63); the far arm is behind the body */
    nearArm: { top: 57, rows: '28-37 27-37*3 26-37*3 26-36*2 25-35 25-34*2 25-35*4 26-34*3 27-34 28-33 29-32 30-31' },
    farArm: { top: 50, rows: '61-66*2 61-67*6 61-68*3 61-69*7 61-70 61-71 62-71 63-72*3 64-72*2 64-71 65-70 66-69 67-68' }
};

/* Small things of the standing whale that keep their shape while everything around them bends:
   the rips in the knees of two pairs of trousers (whale-walk.js puts them on top, for those
   only), and the crease of the thumb (nothing else copies from there). */
const RIPS = '84:40-43,57-59;85:39-44,56-60;86:40-43,57-59;87:40-43,57-59';
const CREASE = ['31,70', '31,71', '32,72', '33,73'];

/* rows that are a line of one pixel on some clothes: a hem, a stripe, a cuff. Where a limb
   gets shorter, these stay as long as they can. */
const THIN = { nearLeg: [85, 91], farLeg: [85, 91], nearArm: [58, 70], farArm: [71] };

/* the last spot of the outline, seen from its start: above it a limb is part of the body */
const INNER_END = { nearLeg: [49, 83], farLeg: [50, 83], nearArm: [37, 63], farArm: [62, 70] };

/* A near limb is drawn from its back edge (left) down and up again on the right,
   a far limb the other way round: from its outer edge on the right. */
const FROM_RIGHT = { nearLeg: false, farLeg: true, nearArm: false, farArm: true };

/* the lower corner of the near hand, where a jewel hangs; each step has a mark for it */
const FINGERTIP = '33,77';

/* ---------- the six steps ----------
   drop: how far the body is below its standing height; nod: how far the head
   goes forward. The legs are drawn
   where they are, the arms on the standing body (they go down with it).
   marks: spot of the drawing > spot of the standing whale, along the outline.
   lines: "84,83>85": row 85 of the standing whale, for example a hem, goes straight
   across, from row 84 at the left edge of the drawing to row 83 at the right edge.
   The rows between two lines lie evenly between them; below the last line comes
   the foot or the hand.
   rips, crease: "row:from-to > first spot of the standing whale".
   pins: more marks, inside the drawing.
   hand, farHand: how far the hands move, for what they hold. */
const STEPS = [
    {   /* 1: the near leg stands and moves back, the far knee is up with its foot in the air */
        drop: 1, nod: 1,
        nearLeg: {
            top: 75, rows: '38-49*7 38-50*2 38-49*2 38-48*2 38-47 37-47 37-46 36-46*3 36-45 35-45 35-46 35-47 36-47 37-46',
            marks: '38,75>38,74 38,88>37,87 37,89>37,88 37,90>37,90 36,94>36,94 35,95>35,95 35,97>34,97 36,98>34,98 37,99>34,99 46,99>47,99 ' +
                '47,98>47,98 47,97>47,97 46,96>46,96 45,95>45,95 45,94>45,94 46,93>46,93 46,90>46,89 47,88>47,87 48,87>47,86 49,85>48,84 50,83>49,83',
            rips: '85:42-45>40,84 86:41-46>39,85 87:42-45>40,86 88:42-45>40,87',
            lines: '75,75>74 89,89>88 90,90>90 94,94>94'
        },
        farLeg: {
            top: 75, rows: '50-61*5 50-62*2 51-62 51-63 52-63 53-63 54-63 55-63 55-62 54-62*2 54-63 53-64 53-65 54-65 55-65 58-64',
            marks: '61,75>61,74 61,79>61,78 62,80>62,79 63,83>62,84 63,85>61,87 62,88>60,90 62,90>61,94 63,91>62,95 65,93>64,97 65,95>64,98 64,96>64,99 55,95>53,99 ' +
                '54,94>52,99 53,93>52,98 53,92>52,97 54,91>53,95 54,90>52,94 54,89>52,92 55,88>52,90 55,87>52,89 53,85>53,87 52,84>52,85 51,83>50,83',
            rips: '83:59-61>57,84 84:58-62>56,85 85:59-61>57,87',
            lines: '75,75>74 82,81>81 84,83>84 85,84>85 86,86>88 87,87>91 90,90>94'
        },
        nearArm: {
            top: 57, rows: '27-38 27-38 26-38 26-37*2 26-36*3 27-37 27-38*2 28-39*2 28-38 29-39 30-40 31-40 32-40 33-39 35-38',
            marks: '27,57>28,57 26,59>27,59 26,63>26,63 28,70>25,70 31,73>26,74 34,75>27,76 36,76>30,79 38,76>32,78 40,74>33,77 40,72>34,74 38,70>34,73 39,69>35,72 39,68>35,70 38,66>34,68 36,64>35,66 36,62>37,63',
            crease: '68:34-34>31,70 69:35-35>31,71 70:36-36>32,72 70:37-37>33,73',
            lines: '57,57>57 60,60>60 69.5,67.5>70'
        },
        farArm: {
            top: 50, rows: '61-65 61-66*2 61-67*5 61-66*4 61-67*5 61-68*6 61-67*2 62-66 63-64',
            marks: '65,50>66,50 67,57>67,57 66,58>68,58 67,62>69,62 68,67>69,67 68,72>72,72 67,74>72,75 66,75>70,77 64,76>68,79 63,76>67,79 62,75>64,76',
            lines: '50,50>50 71,71>71'
        },
        hand: [5, -2], farHand: [-4, -3]
    },
    {   /* 2: the near foot pushes off on its toes, the far foot lands in front */
        drop: 2, nod: 1,
        nearLeg: {
            top: 76, rows: '39-49*3 39-50 40-50*2 40-51*2 39-50*2 39-49 37-49 36-49 35-48 34-47 33-46 33-45 33-44 34-43 35-43 37-43 40-43',
            marks: '39,76>38,74 39,77>38,75 40,80>38,78 40,83>38,81 39,84>38,82 39,86>38,85 37,87>37,88 36,88>36,94 35,89>35,95 34,90>35,96 33,91>34,97 33,93>34,99 ' +
                '43,97>47,99 43,96>47,98 43,95>47,97 43,94>45,95 44,93>45,94 45,92>46,93 48,89>46,89 49,88>47,87 49,87>47,86 50,85>48,84 51,83>49,83',
            rips: '85:44-44>41,85 85:45-46>41,84 86:43-47>40,85 87:43-43>40,87 87:44-46>40,86 88:44-45>42,87',
            lines: '76,76>74 83,83>81 85,85>84 86,86>85 88,93>94'
        },
        farLeg: {
            top: 76, rows: '50-61 50-62*2 51-62*2 51-63 52-63*2 53-63 54-63*2 55-64*2 56-64*5 55-64 55-65 55-66 55-67*2 56-67',
            marks: '61,76>61,74 62,77>61,75 62,80>61,78 63,81>62,79 63,85>62,84 63,86>62,85 64,87>62,86 64,88>61,87 64,94>61,94 65,95>62,95 66,96>63,96 67,97>64,97 67,99>64,99 ' +
                '56,99>52,99 55,98>52,98 55,97>52,97 55,96>53,96 55,95>53,95 55,94>52,94 56,93>52,93 56,90>52,89 55,88>53,87 55,87>52,86 54,86>52,85 54,85>51,84 52,83>50,83',
            rips: '85:60-62>57,84 86:59-62>56,85 87:60-62>57,86 88:60-62>57,87',
            lines: '76,76>74 83,83>81 85,85>84 89,89>88 90,90>90 94,94>94'
        },
        nearArm: {
            top: 57, rows: '28-38*3 28-37 28-38 28-39 28-40 28-42 29-43 29-44 30-44 31-43 32-44 33-45 34-45 35-45 37-44 39-43',
            marks: '28,57>28,57 28,62>26,62 31,68>25,67 33,70>25,71 36,72>26,74 38,73>27,76 40,74>30,79 43,74>32,78 44,73>33,77 45,71>34,75 44,69>34,74 43,68>34,73 44,67>35,72 44,66>35,71 43,65>35,71 42,64>35,70 40,63>34,67 38,61>36,65 37,60>37,63',
            crease: '66:39-39>31,70 67:40-40>31,71 68:41-41>32,72 68:42-42>33,73',
            lines: '57,57>57 60,59>60 69.4,64.4>70'
        },
        farArm: {
            top: 50, rows: '61-65*3 61-66*6 61-65*11 61-64*4 62-64 63-64 63-63',
            marks: '65,50>66,50 65,52>67,52 66,53>67,53 66,58>68,58 65,59>68,60 65,69>71,69 64,70>71,70 64,74>72,75 64,75>71,76 63,76>68,79',
            lines: '50,50>50 71,71>71'
        },
        hand: [9, -4], farHand: [-7, -3]
    },
    {   /* 3: the near foot swings forward, knee first; the far leg carries the whale */
        drop: 1, nod: 0,
        nearLeg: {
            top: 75, rows: '38-49*4 39-49*2 40-50 40-51 41-51*5 40-50*2 39-49 38-49 38-48*2 39-49 40-49 41-49 43-47',
            marks: '38,75>38,74 38,78>38,77 39,79>38,78 40,81>38,81 41,83>38,84 41,85>37,87 41,87>37,90 40,89>36,94 39,90>35,95 38,91>35,96 38,92>34,97 38,93>34,98 39,94>34,99 ' +
                '47,97>45,99 49,96>47,99 49,95>47,98 49,94>47,97 48,93>45,95 48,92>45,94 49,91>46,93 50,89>46,91 51,87>46,89 51,85>47,87 51,83>48,84 51,82>49,83',
            rips: '83:47-48>41,84 84:46-49>40,85 85:47-48>41,87',
            lines: '75,75>74 81,81>80 83,83>84 84,84>85 85,86>88 87,89>91 89,92>94'
        },
        farLeg: {
            top: 75, rows: '50-61*6 49-61 48-60*6 49-59 50-59 51-59*4 51-60 51-61 51-62 51-63*2 52-63',
            marks: '61,75>61,74 61,79>61,78 61,81>62,80 60,82>62,81 60,85>62,84 60,87>62,86 59,88>61,87 59,93>60,93 60,94>61,94 61,95>62,95 62,96>63,96 63,97>64,97 63,99>64,99 ' +
                '52,99>52,99 51,98>52,98 51,97>52,97 51,96>53,96 51,95>53,95 51,94>52,94 51,90>52,90 50,89>52,89 49,88>53,87 48,87>52,86 48,85>51,84 48,82>50,83',
            rips: '85:56-58>57,84 86:55-59>56,85 87:56-58>57,86 88:56-58>57,87',
            lines: '75,75>74 89,89>88 90,90>90 94,94>94'
        },
        nearArm: {
            top: 57, rows: '27-37*3 26-36*4 25-36 25-35*3 25-34*2 25-35 25-36*2 26-35 26-34 26-35 27-35*2 28-34 29-33',
            marks: '27,57>28,57 27,59>27,60 26,60>26,61 26,63>26,65 25,64>25,66 25,72>25,72 26,73>26,73 26,75>26,75 27,76>27,76 28,78>28,77 29,79>30,79 33,79>31,79 34,78>32,78 35,77>33,77 35,75>34,75 34,74>34,74 35,73>34,73 36,72>35,72 36,71>35,71 35,70>35,70 34,69>34,68 35,67>35,66 36,64>36,65 36,60>37,63',
            crease: '71:31-31>31,70 72:32-32>31,71 73:33-33>32,72',
            lines: '57,57>57 66,66>66 68,68>67 71,71>70'
        },
        farArm: {
            top: 50, rows: '61-65 61-66*2 61-67*6 61-68*3 61-69*6 61-70*3 62-70 62-71*2 63-71*3 64-70 64-69 65-66',
            marks: '65,50>66,50 66,52>66,51 67,53>67,53 67,58>68,58 68,59>68,59 69,62>69,61 69,67>69,67 70,68>70,68 71,72>72,72 71,76>72,75 70,77>71,76 69,78>70,77 66,79>68,79 65,79>67,79 64,78>66,78 64,77>65,77 63,76>64,76 63,74>64,74 62,73>63,73 62,72>63,72 62,71>62,70',
            lines: '50,50>50 71,71>71'
        },
        hand: [0, 0], farHand: [-1, 0]
    },
    {   /* 4: the near leg crosses in front of the far one, its foot lifted */
        drop: 1, nod: 0,
        nearLeg: {
            top: 75, rows: '38-49*5 39-49 39-50 40-51*2 41-52*2 42-52 43-53*3 43-54 43-55*3 44-55 45-49',
            marks: '38,75>38,74 38,79>38,78 39,80>38,79 40,83>38,84 41,85>37,87 42,86>37,89 43,90>36,94 43,91>35,95 43,92>35,96 43,93>34,98 44,94>34,99 45,95>35,99 ' +
                '49,95>39,99 55,94>47,99 55,93>47,98 55,91>47,97 54,90>46,96 53,89>45,95 53,88>45,94 53,87>46,91 52,85>47,87 51,83>48,84 51,82>49,83',
            rips: '83:48-49>41,84 84:47-50>40,85 85:48-49>41,87',
            lines: '75,75>74 81,81>80 83,83>84 84,84>85 86,86>88 87,87>91 90,88>94'
        },
        farLeg: {
            top: 75, rows: '50-61*4 50-60*3 48-59*2 47-58*2 46-57*2 46-56*3 46-55*4 46-56 46-57 46-58*2 47-58',
            marks: '61,75>61,74 61,78>61,77 60,79>61,78 60,81>62,80 59,83>62,82 58,85>62,84 57,87>62,86 56,88>61,87 56,90>60,89 55,91>60,90 55,94>61,94 56,95>62,95 57,96>63,96 58,97>64,97 58,99>64,99 ' +
                '47,99>52,99 46,98>52,98 46,97>52,97 46,96>53,96 46,95>53,95 46,94>52,94 46,90>52,90 46,88>53,87 46,87>52,86 47,85>51,84 48,82>50,83',
            rips: '85:54-56>57,84 86:53-56>56,85 87:54-56>57,86 88:54-55>57,87',
            lines: '75,75>74 89,89>88 90,90>90 94,94>94'
        },
        nearArm: {
            top: 57, rows: '27-37*2 26-37*2 25-36*2 24-36 24-35 24-34*2 23-33*4 23-34*2 24-33 24-32*2 25-32 26-31 27-30',
            marks: '27,57>28,57 26,59>27,60 25,61>26,61 24,63>26,64 24,66>25,66 23,67>25,67 23,72>25,72 24,73>26,73 24,75>26,75 25,76>27,76 26,77>28,77 27,78>30,79 30,78>31,79 31,77>33,77 32,76>34,76 32,74>34,74 33,73>34,73 34,72>35,72 34,71>35,71 33,70>35,70 33,67>34,67 34,65>35,66 35,64>36,65 36,61>37,63',
            crease: '70:29-29>31,70 71:30-30>31,71 72:31-31>32,72 73:32-32>33,73',
            lines: '57,57>57 70,70>70'
        },
        farArm: {
            top: 50, rows: '61-65 61-66 61-67*3 61-68*2 61-69*4 61-70*4 61-71*5 61-70*3 61-69*2 62-68 63-67 64-66',
            marks: '65,50>66,50 66,51>66,51 67,52>67,52 68,55>67,55 69,57>67,57 69,60>68,60 70,61>69,61 71,65>69,65 71,69>70,68 70,70>71,70 70,72>72,72 69,74>72,75 68,75>71,76 67,76>70,77 66,77>68,79 64,77>67,79 63,76>66,78 62,75>64,76',
            lines: '50,50>50 71,71>71'
        },
        hand: [-2, -1], farHand: [-2, -2]
    },
    {   /* 5: the near foot lands in front, the far leg bends behind it */
        drop: 2, nod: 0,
        nearLeg: {
            top: 76, rows: '38-49*4 38-50*2 39-51*2 40-52*2 41-53 42-53*2 43-53*2 44-53*3 44-54 43-55 43-56 43-57 44-57 45-57',
            marks: '38,76>38,74 38,81>38,79 39,82>38,81 40,85>38,84 42,87>37,87 42,88>37,88 43,89>37,89 44,91>37,91 44,94>36,94 43,95>35,95 43,96>35,96 43,97>34,97 44,98>34,98 45,99>34,99 ' +
                '57,99>47,99 57,98>47,98 57,97>47,97 56,96>46,96 55,95>45,95 54,94>45,94 53,93>46,93 53,88>46,88 53,87>47,87 52,85>48,84 51,82>49,83',
            rips: '85:49-50>41,84 86:48-51>40,85 87:49-50>41,87',
            lines: '76,76>74 82,82>80 83,83>82 85,85>84 86,86>85 87,87>87 94,94>94'
        },
        farLeg: {
            top: 76, rows: '50-61*4 50-60*2 49-60*3 47-59*2 46-58 46-58 45-57 45-56 45-55 45-54 45-53 45-52 45-51 46-51 48-51',
            marks: '61,76>61,74 61,79>61,77 60,80>61,78 60,84>62,81 59,86>62,83 58,87>62,84 57,89>61,87 56,90>61,88 55,91>60,89 54,92>60,91 53,93>61,94 52,94>62,95 51,95>64,97 51,97>64,99 ' +
                '48,97>54,99 45,95>52,98 45,93>53,95 45,91>52,94 45,89>52,90 46,88>53,87 46,87>51,84 49,82>50,83',
            rips: '87:55-56>57,84 88:54-57>56,85 89:55-56>57,87',
            lines: '76,76>74 81,81>79 84,85>82 86,87>84 87,88>85 88,89>87 89,90>88 90,92>91 91,93>94'
        },
        nearArm: {
            top: 57, rows: '27-37*2 26-37*2 25-36 24-36 24-35 24-34*2 23-33*4 23-34*2 24-33 24-32*2 25-32 26-31 27-30',
            marks: '27,57>28,57 26,59>27,60 25,61>26,61 24,62>26,63 24,65>25,66 23,66>25,67 23,71>25,72 24,72>26,73 24,74>26,75 25,75>27,76 26,76>28,77 27,77>30,79 30,77>31,79 31,76>33,77 32,75>34,76 32,73>34,74 33,72>34,73 34,71>35,72 34,70>35,71 33,69>35,70 33,66>34,67 34,64>35,66 35,63>36,65 36,61>37,63',
            crease: '69:29-29>31,70 70:30-30>31,71 71:31-31>32,72 72:32-32>33,73',
            lines: '57,57>57 60,60>60 61,61>62 69,69>70'
        },
        farArm: {
            top: 50, rows: '61-65 61-66 61-67*3 61-68*2 61-69*3 61-70*4 61-71*5 61-70*3 61-69*2 62-68 63-67 64-66',
            marks: '65,50>66,50 66,51>66,51 67,52>67,52 68,55>67,55 69,57>67,57 69,59>68,60 70,60>69,61 71,64>69,65 71,68>70,68 70,69>71,70 70,71>72,72 69,73>72,75 68,74>71,76 67,75>70,77 66,76>68,79 64,76>67,79 63,75>66,78 62,74>64,76',
            lines: '50,50>50 60,60>60 62,61>62 71,70>71'
        },
        hand: [-2, -2], farHand: [-2, -3]
    },
    {   /* 6: the near leg stands, the far leg swings forward, knee first */
        drop: 1, nod: 0,
        nearLeg: {
            top: 75, rows: '38-49*6 38-50*2 39-50*3 40-50*2 40-49*2 41-49*4 41-50 41-51 40-52 40-53*3',
            marks: '38,75>38,74 38,82>38,81 39,83>38,82 39,85>38,84 40,87>37,87 40,89>37,89 41,90>37,90 41,94>36,94 41,95>35,95 40,96>35,96 40,97>34,97 40,98>34,98 40,99>34,99 ' +
                '53,99>47,99 53,98>47,98 53,97>47,97 52,96>46,96 51,95>45,95 50,94>45,94 49,93>46,93 49,88>46,88 50,87>47,87 50,85>48,84 50,81>49,83',
            rips: '85:45-47>40,84 86:44-48>39,85 87:45-47>40,87',
            lines: '75,75>74 85,85>84 86,86>85 87,87>87 94,94>94',
            pins: '48,79>47,78 48,80>47,79 48,81>46,81 49,81>47,81 48,82>46,82 49,82>47,82 47,83>45,83 48,83>46,83 ' +
                '47,84>44,84 48,84>45,84 48,85>45,84 48,87>45,87 47,88>43,88 48,88>45,88 47,89>44,89 48,89>45,89 47,90>44,90 48,90>45,90'
        },
        farLeg: {
            top: 75, rows: '50-61*5 50-62*2 48-62 47-62 45-62*2 43-61 42-60 41-59 41-58*2 41-57*2 43-58 45-58 48-58 50-56',
            marks: '61,75>61,74 61,79>61,78 62,80>62,79 62,84>62,84 61,86>61,87 60,87>61,88 59,88>60,90 58,89>60,92 58,90>61,94 57,91>62,95 57,92>63,96 58,93>64,97 58,94>64,98 58,95>64,99 ' +
                '50,96>54,99 43,93>52,98 41,88>53,95 42,87>52,91 43,86>53,88 45,84>51,84 48,82>50,83',
            rips: '84:59-60>57,84 85:58-61>56,85 86:59-60>57,87',
            lines: '75,75>74 82,82>81 84,84>84 85,85>85 86,87>88 86.5,88.5>91 87,90>94',
            pins: '51,84>55,84 51,85>55,85 51,86>56,86 51,87>56,88 50,88>57,91 50,89>57,93'
        },
        nearArm: {
            top: 57, rows: '28-38*2 28-37 27-37*4 26-36*4 26-35*2 26-36 26-37*2 27-36 27-35 27-36 28-36*2 29-35 30-34',
            marks: '28,57>28,57 28,59>27,60 27,60>26,61 27,63>26,65 26,64>25,66 26,72>25,72 27,73>26,73 27,75>26,75 28,76>27,76 29,78>28,77 30,79>30,79 34,79>31,79 35,78>32,78 36,77>33,77 36,75>34,75 35,74>34,74 36,73>34,73 37,72>35,72 37,71>35,71 36,70>35,70 35,69>34,68 36,67>35,66 36,64>36,65 37,60>37,63',
            crease: '71:32-32>31,70 72:33-33>31,71 73:34-34>32,72',
            lines: '57,57>57 66,66>66 68,68>67 71,71>70'
        },
        farArm: {
            top: 50, rows: '61-65 61-66*2 61-67*6 61-68*3 61-69*6 61-70*3 62-70 62-71*2 63-71*3 64-70 64-69 65-66',
            marks: '65,50>66,50 66,52>66,51 67,53>67,53 67,58>68,58 68,59>68,59 69,62>69,61 69,67>69,67 70,68>70,68 71,72>72,72 71,76>72,75 70,77>71,76 69,78>70,77 66,79>68,79 65,79>67,79 64,78>66,78 64,77>65,77 63,76>64,76 63,74>64,74 62,73>63,73 62,72>63,72 62,71>62,70',
            lines: '50,50>50 71,71>71'
        },
        hand: [1, 0], farHand: [-1, 0]
    }
];

/* ---------- drawings ---------- */

/* '38-49*2 38-48' -> [[38, 49], [38, 49], [38, 48]] */
function spans(text) {
    const out = [];
    text.trim().split(/\s+/).forEach(function (part) {
        const m = /^(\d+)-(\d+)(?:\*(\d+))?$/.exec(part);
        if (!m) throw new Error('not a row: ' + part);
        for (let k = 0; k < (m[3] ? Number(m[3]) : 1); k++) out.push([Number(m[1]), Number(m[2])]);
    });
    return out;
}

/* a drawing with quick lookups: has(x, y) */
function drawing(d) {
    const rows = spans(d.rows);
    return {
        top: d.top, rows: rows, bottom: d.top + rows.length - 1,
        has: function (x, y) { const r = rows[y - d.top]; return !!r && x >= r[0] && x <= r[1]; }
    };
}

/* The outline of a drawing in order: down one side, along the bottom, up the other
   side. It has every spot with nothing above, below, left or right of it. */
function outline(d, fromRight) {
    const flip = fromRight ? function (r) { return [-r[1], -r[0]]; } : function (r) { return r; };
    const rows = d.rows.map(flip), last = rows.length - 1, down = [], up = [];
    rows.forEach(function (r, k) {
        const above = rows[k - 1], below = rows[k + 1], y = d.top + k;
        if (k === last) {
            for (let x = (above && above[0] > r[0] ? Math.min(above[0] - 1, r[1]) : r[0]); x > r[0]; x--) down.push([x, y]);
            for (let x = r[0]; x <= r[1]; x++) down.push([x, y]);
            return;
        }
        for (let x = (above && above[0] > r[0] ? Math.min(above[0] - 1, r[1]) : r[0]); x >= r[0]; x--) down.push([x, y]);
        for (let x = r[0] + 1; x < Math.min(below[0], r[1] + 1); x++) down.push([x, y]);
    });
    for (let k = last - 1; k >= 0; k--) {
        const r = rows[k], above = rows[k - 1], below = rows[k + 1], y = d.top + k;
        for (let x = Math.max(below[1] + 1, r[0]); x < r[1]; x++) up.push([x, y]);
        up.push([r[1], y]);
        if (above) for (let x = r[1] - 1; x > Math.max(above[1], r[0] - 1); x--) up.push([x, y]);
    }
    const seen = new Set();
    return down.concat(up).filter(function (p) { const k = p.join(); if (seen.has(k)) return false; seen.add(k); return true; })
        .map(function (p) { return fromRight ? [-p[0], p[1]] : p; });
}

/* how far along its outline each spot is */
function distances(line) {
    let sum = 0;
    return line.map(function (p, k) { if (k) sum += Math.hypot(p[0] - line[k - 1][0], p[1] - line[k - 1][1]); return sum; });
}

/* A limb of the standing whale: its outline in order (line), the part of that where the
   limb is free of the body (edge), and everything else (inside); lists of [x, y] */
function standing(name) {
    const from = drawing(STANDING[name]), line = outline(from, FROM_RIGHT[name]);
    const edge = line.slice(0, line.findIndex(function (p) { return p.join() === INNER_END[name].join(); }) + 1), inside = [];
    const onEdge = new Set(edge.map(String));
    from.rows.forEach(function (r, k) { for (let x = r[0]; x <= r[1]; x++) if (!onEdge.has(x + ',' + (from.top + k))) inside.push([x, from.top + k]); });
    return { line: line, edge: edge, inside: inside };
}

/* ---------- the lines across a limb ----------
   Gives a test: which row of the standing whale comes at spot x, y of the drawing?
   null below the last line, where the foot or the hand is. */
function across(name, step) {
    const to = drawing(step[name]), lines = [];
    const edge = function (y, side) { return to.rows[Math.round(y) - to.top][side]; };
    let above = null;
    step[name].lines.split(' ').forEach(function (part) {
        const m = /^([\d.]+),([\d.]+)>(\d+)$/.exec(part).map(Number), line = { left: m[1], right: m[2], row: m[3] };
        for (let row = above ? above.row + 1 : line.row; row <= line.row; row++) {
            const t = above ? (row - above.row) / (line.row - above.row) : 1, a = above || line;
            const left = a.left + t * (line.left - a.left), right = a.right + t * (line.right - a.right);
            lines.push({ row: row, left: left, right: right, x0: edge(left, 0), x1: edge(right, 1) });
        }
        above = line;
    });
    const last = lines[lines.length - 1];
    const height = function (l, x) { return l.left + (l.right - l.left) * Math.max(0, Math.min(1, (x - l.x0) / (l.x1 - l.x0))); };
    return function (x, y) {
        if (y > Math.round(height(last, x))) return null;
        /* the lines that go through this spot: first one that is thin on some clothes, then the nearest */
        let best = null, least = 1e9;
        lines.forEach(function (l) {
            const h = height(l, x), far = Math.abs(h - y) - (Math.round(h) === y ? (THIN[name].includes(l.row) ? 2 : 1) : 0);
            if (far < least - 1e-9) { least = far; best = l.row; }
        });
        return best;
    };
}

/* "85:42-45>40,84": from spot 42,85 on, copy the standing whale from spot 40,84 on -> [[42, 85, 40, 84], ...] */
function pieces(text) {
    const out = [];
    text.split(' ').forEach(function (part) {
        const m = /^(\d+):(\d+)-(\d+)>(\d+),(\d+)$/.exec(part).map(Number);
        for (let x = m[2]; x <= m[3]; x++) out.push([x, m[1], m[4] + x - m[2], m[5]]);
    });
    return out;
}

/* ---------- from a drawing to a map: which standing spot goes where ---------- */

function place(name, step) {
    const to = drawing(step[name]), from = drawing(STANDING[name]);
    const whole = standing(name), line = outline(to, FROM_RIGHT[name]), still = whole.line;
    const along = distances(line), stillAlong = distances(still);
    const find = function (list, p, what) {
        const k = list.findIndex(function (q) { return q[0] === p[0] && q[1] === p[1]; });
        if (k < 0) throw new Error(name + ', drop ' + step.drop + ': ' + p + ' is not on the outline ' + what);
        return k;
    };
    const marks = step[name].marks.trim().split(/\s+/).map(function (m) {
        const ends = m.split('>').map(function (p) { return p.split(',').map(Number); });
        return { to: find(line, ends[0], 'of the drawing'), from: find(still, ends[1], 'of the standing whale') };
    });
    marks.forEach(function (m, k) {
        if (k && (m.to <= marks[k - 1].to || m.from < marks[k - 1].from)) throw new Error(name + ', drop ' + step.drop + ': mark ' + (k + 1) + ' goes back: ' + line[m.to] + ' > ' + still[m.from]);
    });

    /* the outline: between two marks evenly */
    const spot = new Map(), map = new Map(), key = function (x, y) { return y * N + x; };
    for (let k = marks[0].to; k <= marks[marks.length - 1].to; k++) {
        const next = Math.max(1, marks.findIndex(function (m) { return m.to >= k; })), a = marks[next - 1], b = marks[next];
        const t = (along[k] - along[a.to]) / (along[b.to] - along[a.to]);
        const want = stillAlong[a.from] + t * (stillAlong[b.from] - stillAlong[a.from]);
        let best = a.from;
        for (let j = a.from; j <= b.from; j++) if (Math.abs(stillAlong[j] - want) < Math.abs(stillAlong[best] - want) - 1e-9) best = j;
        const after = Math.min(still.length - 1, stillAlong[best] < want ? best + 1 : best), before = Math.max(0, after - 1);
        const u = after === before || stillAlong[after] === stillAlong[before] ? 0 : Math.max(0, Math.min(1, (want - stillAlong[before]) / (stillAlong[after] - stillAlong[before])));
        spot.set(key(line[k][0], line[k][1]), [still[before][0] + u * (still[after][0] - still[before][0]), still[before][1] + u * (still[after][1] - still[before][1])]);
        map.set(key(line[k][0], line[k][1]), key(still[best][0], still[best][1]));
    }

    /* above the foot or the hand each row keeps its own outline, so a line across meets it. First
       comes the back edge, then the foot, then the front edge, where the outline starts lower. */
    const rowAt = across(name, step), last = Number(step[name].lines.split('>').pop()), edges = new Set(whole.edge.map(String));
    let front = false;
    for (let k = marks[0].to; k <= marks[marks.length - 1].to; k++) {
        const row = rowAt(line[k][0], line[k][1]);
        if (row === null) {
            const at = map.get(key(line[k][0], line[k][1]));
            if (Math.floor(at / N) <= last) throw new Error(name + ', drop ' + step.drop + ': ' + line[k] + ' is below the last line, but copies ' + at % N + ',' + Math.floor(at / N));
            front = true;
            continue;
        }
        const y = front ? Math.max(row, INNER_END[name][1]) : row, own = [from.rows[y - from.top][front === FROM_RIGHT[name] ? 0 : 1], y];
        if (!edges.has(String(own))) throw new Error(name + ', drop ' + step.drop + ': ' + own + ' is not on the outline of the standing whale');
        spot.set(key(line[k][0], line[k][1]), own);
        map.set(key(line[k][0], line[k][1]), key(own[0], own[1]));
    }

    /* where the limb goes on into the body: the same spot of the standing whale */
    const lift = /Leg/.test(name) ? step.drop : 0, right = FROM_RIGHT[name];
    to.rows.forEach(function (r, k) {
        const y = to.top + k, stand = from.rows[Math.min(from.rows.length - 1, Math.max(0, y - lift - from.top))];
        if (k === 0) for (let x = r[0]; x <= r[1]; x++) if (!spot.has(key(x, y))) spot.set(key(x, y), [stand[0] + (x - r[0]) * (stand[1] - stand[0]) / (r[1] - r[0]), y - lift]);
        const x = right ? r[0] : r[1];
        if (y < line[marks[marks.length - 1].to][1] && !spot.has(key(x, y))) spot.set(key(x, y), [right ? stand[0] : stand[1], y - lift]);
    });

    if (step[name].crease) {
        pieces(step[name].crease).forEach(function (p) {
            if (spot.has(key(p[0], p[1])) || !to.has(p[0], p[1])) throw new Error(name + ', drop ' + step.drop + ': no room for the crease at ' + p);
            spot.set(key(p[0], p[1]), [p[2], p[3]]);
            map.set(key(p[0], p[1]), key(p[2], p[3]));
        });
    }

    (step[name].pins || '').split(' ').filter(Boolean).forEach(function (part) {
        const ends = part.split('>').map(function (p) { return p.split(',').map(Number); });
        if (spot.has(key(ends[0][0], ends[0][1])) || !to.has(ends[0][0], ends[0][1])) throw new Error(name + ', drop ' + step.drop + ': no room for a pin at ' + ends[0]);
        spot.set(key(ends[0][0], ends[0][1]), ends[1]);
    });

    /* inside: every spot is the average of the four around it */
    const inside = [], value = new Map(spot);
    to.rows.forEach(function (r, k) {
        for (let x = r[0]; x <= r[1]; x++) {
            const y = to.top + k;
            if (spot.has(key(x, y))) continue;
            inside.push([x, y]);
            value.set(key(x, y), [x, Math.min(98, y - lift)]);
        }
    });
    for (let round = 0; round < 1500; round++) {
        inside.forEach(function (p) {
            let sx = 0, sy = 0, n = 0;
            [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
                const v = value.get(key(p[0] + d[0], p[1] + d[1]));
                if (v && to.has(p[0] + d[0], p[1] + d[1])) { sx += v[0]; sy += v[1]; n++; }
            });
            value.set(key(p[0], p[1]), [sx / n, sy / n]);
        });
    }

    /* Which spot to copy: in the row that the lines say, the nearest inner spot. In the foot and the
       hand a row up or down counts double, so stripes stay straight there too. */
    const inner = whole.inside.filter(function (p) { return name !== 'nearArm' || !CREASE.includes(String(p)); });
    const fits = function (at, y) { const row = rowAt(at % N, Math.floor(at / N)); return row === null ? y > last : y === row; };
    value.forEach(function (v, at) {
        if (map.has(at)) return;
        let best = null, near = 1e9;
        inner.forEach(function (p) {
            if (!fits(at, p[1])) return;
            const d = (p[0] - v[0]) * (p[0] - v[0]) + 4 * (p[1] - v[1]) * (p[1] - v[1]);
            if (d < near - 1e-9) { near = d; best = p; }
        });
        map.set(at, key(best[0], best[1]));
    });

    /* A spot that goes another way than those around it makes a straight line ragged: it joins them. */
    const free = new Set(inner.map(function (p) { return key(p[0], p[1]); }));
    for (let round = 0; round < 4; round++) {
        inside.forEach(function (p) {
            const at = key(p[0], p[1]), ways = [1, -1, N, -N].filter(function (d) { return free.has(map.get(at + d)); }).map(function (d) { return map.get(at + d) - at - d; });
            const way = ways.find(function (w) { return ways.filter(function (v) { return v === w; }).length >= 3; });
            if (way !== undefined && free.has(at + way) && fits(at, Math.floor((at + way) / N))) map.set(at, at + way);
        });
    }
    return map;
}

/* the rips of both knees; the near leg is in front of the far one */
function placeRips(step) {
    const map = new Map(), near = drawing(step.nearLeg);
    pieces(step.farLeg.rips).filter(function (p) { return !near.has(p[0], p[1]); }).concat(pieces(step.nearLeg.rips)).forEach(function (p) {
        map.set(p[1] * N + p[0], p[3] * N + p[2]);
    });
    return map;
}

/* ---------- write it down ----------
   Rows "y:x:codes;": from column x on, two letters for each spot say how far
   away the standing spot is, across and down. */
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-', MIDDLE = 32;

function encode(map) {
    const rows = [];
    let last = null;
    [...map.keys()].sort(function (a, b) { return a - b; }).forEach(function (at) {
        const x = at % N, y = Math.floor(at / N), from = map.get(at);
        const dx = from % N - x + MIDDLE, dy = Math.floor(from / N) - y + MIDDLE;
        if (dx < 0 || dx > 63 || dy < 0 || dy > 63) throw new Error('too far: ' + x + ',' + y);
        if (!last || last.at !== at - 1 || last.y !== y) { last = { y: y, x: x, codes: '' }; rows.push(last); }
        last.codes += LETTERS[dx] + LETTERS[dy];
        last.at = at;
    });
    return rows.map(function (r) { return r.y + ':' + r.x + ':' + r.codes; }).join(';');
}

/* every limb of every step: { drop, nod, hand, farHand, tip, nearLeg: Map, farLeg: Map, rips: Map, nearArm: Map, farArm: Map } */
function build() {
    return STEPS.map(function (step) {
        const tip = step.nearArm.marks.split(' ').find(function (m) { return m.split('>')[1] === FINGERTIP; }).split('>')[0].split(',').map(Number);
        const out = { drop: step.drop, nod: step.nod, hand: step.hand, farHand: step.farHand, rips: placeRips(step), tip: FINGERTIP.split(',').map(function (v, k) { return tip[k] - v; }) };
        ['nearLeg', 'farLeg', 'nearArm', 'farArm'].forEach(function (name) { out[name] = place(name, step); });
        return out;
    });
}

module.exports = { build: build, encode: encode, STANDING: STANDING, STEPS: STEPS, drawing: drawing, outline: outline };

if (require.main === module) {
    const steps = build();
    const text = '/* Auto-generated by tools/world-poses.js - do not edit.\n' +
        '   Only positions on the 100 x 100 picture, no colours and no pictures.\n' +
        '   standing: the arms and legs of the standing whale, their outline (edge) and the\n' +
        '   rest, as rows "66:25-35,40" (row 66, columns 25 to 35, and column 40).\n' +
        '   rips: where two pairs of trousers have ripped knees.\n' +
        '   steps: the six steps of the walk. For every spot of a leg or an arm, which spot of\n' +
        '   the standing whale it copies.\n' +
        '     drop    how far the body is below its standing height\n' +
        '     nod     how far the head goes forward\n' +
        '     hand    how far the near hand moved, with whatever it holds; tip: its fingertip;\n' +
        '             farHand: the far hand\n' +
        '     legs, rips, nearArm, farArm    rows "y:x:codes", two letters for each spot from column x on */\n' +
        '(function (root, factory) {\n    if (typeof module === \'object\' && module.exports) module.exports = factory();\n    else root.WhalePoses = factory();\n' +
        '})(typeof globalThis !== \'undefined\' ? globalThis : this, function () {\n    \'use strict\';\n    return {\n        standing: {\n' +
        Object.keys(STANDING).map(function (name) {
            const limb = standing(name);
            return '            ' + name + ': {\n                edge: \'' + rowsOf(limb.edge) + '\',\n                inside: \'' + rowsOf(limb.inside) + '\'\n            }';
        }).join(',\n') + '\n        },\n        rips: \'' + RIPS + '\',\n        steps: [\n' +
        steps.map(function (s) {
            const legs = new Map(s.farLeg);
            s.nearLeg.forEach(function (from, at) { legs.set(at, from); });      /* the near leg is in front */
            return '            {\n                drop: ' + s.drop + ', nod: ' + s.nod + ', hand: [' + s.hand.join(', ') + '], tip: [' + s.tip.join(', ') + '], farHand: [' + s.farHand.join(', ') + '],\n' +
                '                legs: \'' + encode(legs) + '\',\n                rips: \'' + encode(s.rips) + '\',\n                nearArm: \'' + encode(s.nearArm) + '\',\n                farArm: \'' + encode(s.farArm) + '\'\n            }';
        }).join(',\n') + '\n        ]\n    };\n});\n';
    fs.writeFileSync(path.join(__dirname, '..', 'world', 'whale-poses.js'), text);
    console.log('world/whale-poses.js: ' + steps.length + ' steps, ' + text.length + ' characters');
}
