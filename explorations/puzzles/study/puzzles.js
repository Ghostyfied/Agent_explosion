// Written by `node build.js`. The study's puzzle set and each puzzle's deduction profile.
globalThis.STUDY = {
 "version": "axpsh5",
 "thresholds": {
  "fewMax": 24,
  "manyMin": 28,
  "lowMax": 0.48,
  "highMin": 0.65,
  "pool": 4000
 },
 "warmup": {
  "id": "warmup",
  "cell": "warmup",
  "seed": 900000,
  "rows": [
   "000000",
   "001010",
   "001110",
   "000010",
   "110111",
   "000010"
  ],
  "steps": 10,
  "passes": 2,
  "counts": {
   "exact": 2,
   "overlap": 0,
   "finish": 5,
   "reason": 3
  },
  "reasonShare": 0.222,
  "longestChain": 2
 },
 "sets": [
  "A",
  "B"
 ],
 "puzzles": [
  {
   "id": "A-few-low-1",
   "cell": "few-low",
   "set": "A",
   "seed": 379,
   "rows": [
    "0000000110",
    "0111111111",
    "0011111111",
    "0001111111",
    "1111111110",
    "1111111111",
    "1111111110",
    "0011100110",
    "0011110000",
    "0011100000"
   ],
   "steps": 22,
   "passes": 3,
   "counts": {
    "exact": 1,
    "overlap": 5,
    "finish": 6,
    "reason": 10
   },
   "reasonShare": 0.4,
   "longestChain": 4
  },
  {
   "id": "A-few-low-2",
   "cell": "few-low",
   "set": "A",
   "seed": 462,
   "rows": [
    "0111111000",
    "0111111000",
    "0011110110",
    "0001010010",
    "0000111000",
    "1101111000",
    "0111111000",
    "0111111000",
    "0111111110",
    "0011100010"
   ],
   "steps": 22,
   "passes": 3,
   "counts": {
    "exact": 3,
    "overlap": 4,
    "finish": 6,
    "reason": 9
   },
   "reasonShare": 0.39,
   "longestChain": 3
  },
  {
   "id": "A-few-high-1",
   "cell": "few-high",
   "set": "A",
   "seed": 4662,
   "rows": [
    "0000000000",
    "1101100010",
    "0000100110",
    "0000011110",
    "0000111010",
    "0000111100",
    "0111111110",
    "0111101110",
    "1111110000",
    "0001100000"
   ],
   "steps": 22,
   "passes": 4,
   "counts": {
    "exact": 2,
    "overlap": 0,
    "finish": 5,
    "reason": 15
   },
   "reasonShare": 0.73,
   "longestChain": 8
  },
  {
   "id": "A-few-high-2",
   "cell": "few-high",
   "set": "A",
   "seed": 6308,
   "rows": [
    "1100110000",
    "1111111000",
    "0111110000",
    "0001100000",
    "0001110111",
    "1101111111",
    "1100111110",
    "1100011110",
    "1100001110",
    "0000001000"
   ],
   "steps": 22,
   "passes": 3,
   "counts": {
    "exact": 1,
    "overlap": 3,
    "finish": 3,
    "reason": 15
   },
   "reasonShare": 0.72,
   "longestChain": 6
  },
  {
   "id": "A-many-low-1",
   "cell": "many-low",
   "set": "A",
   "seed": 1292,
   "rows": [
    "0001100000",
    "0001111000",
    "0001111000",
    "0000110011",
    "0001110011",
    "0000110000",
    "0000111000",
    "0001111000",
    "0011110000",
    "0011000000"
   ],
   "steps": 30,
   "passes": 5,
   "counts": {
    "exact": 3,
    "overlap": 3,
    "finish": 9,
    "reason": 15
   },
   "reasonShare": 0.39,
   "longestChain": 4
  },
  {
   "id": "A-many-low-2",
   "cell": "many-low",
   "set": "A",
   "seed": 1782,
   "rows": [
    "0010001011",
    "0111111111",
    "1111111110",
    "1111111110",
    "1111111110",
    "1111110000",
    "1111111000",
    "1100011110",
    "1100011111",
    "0100000110"
   ],
   "steps": 30,
   "passes": 4,
   "counts": {
    "exact": 0,
    "overlap": 8,
    "finish": 8,
    "reason": 14
   },
   "reasonShare": 0.42,
   "longestChain": 9
  },
  {
   "id": "A-many-high-1",
   "cell": "many-high",
   "set": "A",
   "seed": 144,
   "rows": [
    "0010110000",
    "0111110110",
    "0111100000",
    "1111000000",
    "1100000110",
    "1100000110",
    "0100001100",
    "0111011110",
    "0011111110",
    "0000011110"
   ],
   "steps": 31,
   "passes": 3,
   "counts": {
    "exact": 1,
    "overlap": 4,
    "finish": 6,
    "reason": 20
   },
   "reasonShare": 0.73,
   "longestChain": 8
  },
  {
   "id": "A-many-high-2",
   "cell": "many-high",
   "set": "A",
   "seed": 1492,
   "rows": [
    "0011000000",
    "0111000000",
    "0000100110",
    "0000111111",
    "0001110011",
    "0100110011",
    "0110011010",
    "1110011111",
    "1111111111",
    "0000111111"
   ],
   "steps": 31,
   "passes": 4,
   "counts": {
    "exact": 1,
    "overlap": 3,
    "finish": 6,
    "reason": 21
   },
   "reasonShare": 0.74,
   "longestChain": 11
  },
  {
   "id": "B-few-low-1",
   "cell": "few-low",
   "set": "B",
   "seed": 3898,
   "rows": [
    "0000000100",
    "0100001110",
    "0000001110",
    "0010001110",
    "0110001110",
    "1111011010",
    "0111111011",
    "0111111010",
    "0011111110",
    "0000001110"
   ],
   "steps": 22,
   "passes": 3,
   "counts": {
    "exact": 0,
    "overlap": 4,
    "finish": 9,
    "reason": 9
   },
   "reasonShare": 0.4,
   "longestChain": 3
  },
  {
   "id": "B-few-low-2",
   "cell": "few-low",
   "set": "B",
   "seed": 6993,
   "rows": [
    "0010010000",
    "0111011000",
    "0010000000",
    "0101011000",
    "0111100000",
    "1111110000",
    "1111110000",
    "1111110010",
    "1111010110",
    "0100011000"
   ],
   "steps": 22,
   "passes": 4,
   "counts": {
    "exact": 2,
    "overlap": 3,
    "finish": 6,
    "reason": 11
   },
   "reasonShare": 0.4,
   "longestChain": 3
  },
  {
   "id": "B-few-high-1",
   "cell": "few-high",
   "set": "B",
   "seed": 7195,
   "rows": [
    "0110011111",
    "0111111111",
    "0011111111",
    "0001110000",
    "0111100000",
    "0111111111",
    "0011111111",
    "0000001111",
    "0000000010",
    "0000000000"
   ],
   "steps": 22,
   "passes": 3,
   "counts": {
    "exact": 2,
    "overlap": 0,
    "finish": 6,
    "reason": 14
   },
   "reasonShare": 0.73,
   "longestChain": 9
  },
  {
   "id": "B-few-high-2",
   "cell": "few-high",
   "set": "B",
   "seed": 2062,
   "rows": [
    "0111000000",
    "0111110000",
    "0111111000",
    "0111111100",
    "0110111000",
    "1110100011",
    "1111110111",
    "0111101110",
    "0111001110",
    "0011001000"
   ],
   "steps": 22,
   "passes": 4,
   "counts": {
    "exact": 2,
    "overlap": 0,
    "finish": 5,
    "reason": 15
   },
   "reasonShare": 0.72,
   "longestChain": 10
  },
  {
   "id": "B-many-low-1",
   "cell": "many-low",
   "set": "B",
   "seed": 6038,
   "rows": [
    "0100000000",
    "1110011110",
    "0111011110",
    "0111001110",
    "0111011110",
    "1100111110",
    "1101111111",
    "1101111111",
    "1111111111",
    "0001101100"
   ],
   "steps": 30,
   "passes": 4,
   "counts": {
    "exact": 3,
    "overlap": 4,
    "finish": 9,
    "reason": 14
   },
   "reasonShare": 0.41,
   "longestChain": 4
  },
  {
   "id": "B-many-low-2",
   "cell": "many-low",
   "set": "B",
   "seed": 1121,
   "rows": [
    "0010000000",
    "0110000011",
    "1100000011",
    "1100000111",
    "0111111110",
    "1111111110",
    "1111111110",
    "1100011110",
    "1111101010",
    "0000000000"
   ],
   "steps": 29,
   "passes": 4,
   "counts": {
    "exact": 1,
    "overlap": 5,
    "finish": 11,
    "reason": 12
   },
   "reasonShare": 0.4,
   "longestChain": 3
  },
  {
   "id": "B-many-high-1",
   "cell": "many-high",
   "set": "B",
   "seed": 1302,
   "rows": [
    "0100000011",
    "0110000111",
    "0110000000",
    "0100010000",
    "0101111111",
    "0111111111",
    "0011101110",
    "0011000110",
    "0000000010",
    "0000000000"
   ],
   "steps": 31,
   "passes": 5,
   "counts": {
    "exact": 2,
    "overlap": 0,
    "finish": 8,
    "reason": 21
   },
   "reasonShare": 0.73,
   "longestChain": 11
  },
  {
   "id": "B-many-high-2",
   "cell": "many-high",
   "set": "B",
   "seed": 5355,
   "rows": [
    "0111111000",
    "0111111000",
    "1111110110",
    "1101100111",
    "1001100110",
    "0001000110",
    "0100000001",
    "1100000111",
    "1100000111",
    "0000000100"
   ],
   "steps": 31,
   "passes": 5,
   "counts": {
    "exact": 0,
    "overlap": 4,
    "finish": 6,
    "reason": 21
   },
   "reasonShare": 0.73,
   "longestChain": 9
  }
 ]
};
