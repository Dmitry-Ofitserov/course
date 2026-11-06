import sys

sys.setrecursionlimit(20000)


class Game:
    """Позиция — кортеж куч. Ходы — функции над одной кучей; ход меняет одну кучу (по выбору игрока)."""

    def __init__(self, ops, goal, up, piles=1):
        self.ops, self.goal, self.up, self.piles = ops, goal, up, piles
        self.memo = {}

    def over(self, pos):
        total = sum(pos)
        return total >= self.goal if self.up else total <= self.goal

    def moves(self, pos):
        out = []
        for i in range(self.piles):
            for op in self.ops:
                x = op(pos[i])
                if x < 0 or x == pos[i]:
                    continue
                nxt = list(pos)
                nxt[i] = x
                out.append(tuple(nxt))
        return out

    def value(self, pos):
        """('W', k) — ходящий выигрывает не позже своего k-го хода; ('L', k) — проигрывает, противник выигрывает своим k-м ходом."""
        if pos in self.memo:
            return self.memo[pos]
        kids = self.moves(pos)
        if any(self.over(p) for p in kids):
            result = ("W", 1)
        else:
            vals = [self.value(p) for p in kids]
            losing = [k for side, k in vals if side == "L"]
            result = ("W", min(losing) + 1) if losing else ("L", max(k for _, k in vals))
        self.memo[pos] = result
        return result


def answers(game, positions, kind20="two"):
    """positions: список (S, позиция). Возвращает ответы 19, 20, 21 по точным значениям позиций."""
    order = sorted(positions, key=lambda sp: -sum(sp[1]) if game.up else sum(sp[1]))
    vals = {s: game.value(pos) for s, pos in order}
    if game.piles == 1:
        r19 = [s for s, pos in positions if vals[s] == ("L", 1)]
    else:
        r19 = [s for s, pos in positions
               if any(not game.over(p) and game.value(p) == ("W", 1) for p in game.moves(pos))]
    r20 = [s for s, _ in positions if vals[s] == ("W", 2)]
    r21 = [s for s, _ in positions if vals[s] == ("L", 2)]
    if not r19 or len(r20) < 2 or not r21:
        return None
    a20 = sorted(r20)[:2] if kind20 == "two" else [min(r20), max(r20)]
    return {"19": min(r19), "20": a20, "21": min(r21), "sets": (r19, r20, r21)}
