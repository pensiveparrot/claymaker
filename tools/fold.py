"""Print one folded OBJ strip for the Follow surface comparison. No dependencies."""
# Two gently inclined faces share a narrow return along the right edge. A Top
# camera sees both surfaces. The midpoint of the front is z=.09 before import.
columns, rows = 61, 31
for i in range(2 * columns):
    front = i < columns
    x = (i if front else 2 * columns - i - 1) / 30 - 1
    for j in range(rows):
        y = j / 30 - .5
        z = (.09 - .08 * y) * (1 if front else -1)
        color = '0.95 0.55 0.23' if front else '0.15 0.76 0.82'
        print('v', x, y, z, color)
for i in range(2 * columns - 1):
    for j in range(rows - 1):
        a = i * rows + j + 1
        print('f', a, a + rows, a + rows + 1, a + 1)
