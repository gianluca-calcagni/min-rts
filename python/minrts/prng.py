"""
Seeded random numbers for MIN-RTS.
Ported from utils.js — SeededRandom: the same seed gives the same sequence in both engines.
"""

_MASK = 0xFFFFFFFF


def _rotate_left(x: int, k: int) -> int:
    return ((x << k) | (x >> (32 - k))) & _MASK


class SeededRandom:
    """The generator known as "xoshiro128**" (Blackman and Vigna, 2018). Its state
    is initialised by "splitmix32"."""

    def __init__(self, seed: int):
        self._state = []
        for _ in range(4):
            seed = (seed + 0x9E3779B9) & _MASK
            z = seed
            z = ((z ^ (z >> 16)) * 0x85EBCA6B) & _MASK
            z = ((z ^ (z >> 13)) * 0xC2B2AE35) & _MASK
            self._state.append(z ^ (z >> 16))

    def next(self) -> float:
        """Get a random number between 0 (included) and 1 (excluded)."""
        s0, s1, s2, s3 = self._state
        result = (_rotate_left((s1 * 5) & _MASK, 7) * 9) & _MASK
        t = (s1 << 9) & _MASK
        s2 ^= s0
        s3 ^= s1
        s1 ^= s2
        s0 ^= s3
        s2 ^= t
        s3 = _rotate_left(s3, 11)
        self._state = [s0, s1, s2, s3]
        return result / 4294967296
