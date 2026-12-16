def coin_change(coins, amount):
    best = [0] + [float("inf")] * amount
    for total in range(1, amount + 1):
        best[total] = min((best[total - c] + 1 for c in coins if c <= total), default=float("inf"))
    return best[amount] if best[amount] < float("inf") else -1
