// An example with one of everything: a Swirl brush, a Star shape, a Twist
// command and a simple file format. Copy it and change what you like.
ClayMaker.plugin({
  name: 'Example tools',
  about: 'Swirl brush, star shape, twist command and raw triangle files.',
  setup(clay) {
    // `out` is how far one point moves at full strength. `q` knows where the
    // point is (x y z), the way to the brush center (dx dy dz), how far out it
    // sits (distance, 0 to 1) and which way the surface faces (nx ny nz).
    clay.brush('Swirl', {
      icon: 'M12 12a3 3 0 1 1 3-3M12 12a7 7 0 1 0-7-7M12 12c0 6-4 9-9 9',
      help: 'Turn the surface around the brush center. Alt turns the other way.',
      shift(out, q) {
        out.x = q.ny*q.dz - q.nz*q.dy;
        out.y = q.nz*q.dx - q.nx*q.dz;
        out.z = q.nx*q.dy - q.ny*q.dx;
      }
    });

    // Any size, any units: the app centers and scales the result.
    clay.shape('Star', () => {
      const points = [0, 0, .3, 0, 0, -.3], triangles = [];
      for (let i = 0; i < 10; i++) {
        const turn = Math.PI*i/5, far = i % 2 ? .45 : 1;
        points.push(far*Math.sin(turn), far*Math.cos(turn), .12, far*Math.sin(turn), far*Math.cos(turn), -.12);
      }
      for (let i = 0; i < 10; i++) {
        const a = 2 + 2*i, b = 2 + 2*((i + 1) % 10);
        triangles.push(0, b, a, 1, a + 1, b + 1, a, b, b + 1, a, b + 1, a + 1);
      }
      return {points, triangles};
    });

    // One undo step. Masked points and locked parts stay put by themselves.
    clay.command('Twist a quarter turn', () => clay.edit('Twist', ({points}) => {
      for (let i = 0; i < points.length; i += 3) {
        const [x, y, z] = points.slice(i, i + 3), turn = y*Math.PI/4;
        points[i] = x*Math.cos(turn) + z*Math.sin(turn);
        points[i + 2] = z*Math.cos(turn) - x*Math.sin(turn);
      }
    }));

    // Nine numbers per line, one line per triangle.
    clay.format({
      title: 'Raw triangles', suffix: '.raw', use: 'POV-Ray and quick scripts. Shape only.',
      write({points, triangles}) {
        const lines = [];
        for (let i = 0; i < triangles.length; i += 3) lines.push([0, 1, 2].flatMap(k => [...points.slice(3*triangles[i + k], 3*triangles[i + k] + 3)]).join(' '));
        return lines.join('\n') + '\n';
      },
      read(bytes) {
        const points = new TextDecoder().decode(bytes).trim().split(/\s+/).map(Number);
        return {points, triangles: Array.from({length: points.length/3}, (_, i) => i)};
      }
    });
  }
});
