def all_paths(graph):
    target = len(graph) - 1
    result, path = [], [0]

    def explore(node):
        if node == target:
            result.append(path[:])
            return
        for nxt in graph[node]:
            path.append(nxt)
            explore(nxt)
            path.pop()

    explore(0)
    return result
