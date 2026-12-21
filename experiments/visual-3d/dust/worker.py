"""Mounted only inside the isolated worker. No host paths in the protocol."""
import ast
import ctypes
import json
import os
import resource
import sys
import time

if ctypes.CDLL('/guard.so').restrict_worker() != 0:
    sys.exit(10)
for key, limit in [(resource.RLIMIT_CPU, 40), (resource.RLIMIT_AS, 4 << 30),
                   (resource.RLIMIT_FSIZE, 16 << 20), (resource.RLIMIT_NOFILE, 128),
                   (resource.RLIMIT_CORE, 0), (resource.RLIMIT_NPROC, 4096)]:
    resource.setrlimit(key, (limit, limit))

# Verify the external mount and syscall policy before reading any program.
import socket
if (os.getuid() == 0 or os.path.exists('/home') or os.path.exists('/run')
        or not os.statvfs('/').f_flag & os.ST_RDONLY
        or os.statvfs('/tmp').f_blocks * os.statvfs('/tmp').f_frsize > 67108864
        or 'SSH_AUTH_SOCK' in os.environ):
    sys.exit(10)
try:
    socket.socket()
except PermissionError:
    pass
else:
    sys.exit(10)

out = os.dup(1)
os.dup2(2, 1)
sys.path.insert(0, '/packages')
# Many multipart outputs import NumPy even when only using scalar arithmetic.
# Do not expose the package namespace (file readers, ctypes, pickle, etc.).
numeric = frozenset("""pi e sin cos tan arcsin arccos arctan arctan2 sqrt hypot
    degrees radians deg2rad rad2deg abs floor ceil exp log clip minimum maximum
    linspace arange array asarray dot cross mean sum stack concatenate zeros ones
    float32 float64 int32 int64""".split())
modules = {'numpy', 'sand3d', 'math', 'random', 'itertools', 'functools', 'collections'}
safe = {'abs','all','any','bool','dict','enumerate','filter','float','int','isinstance',
        'len','list','map','max','min','pow','range','reversed','round','set','sorted',
        'str','sum','tuple','zip','ValueError','Exception','print','slice'}
blocked = {'bpy','os','sys','ctypes','subprocess','export','load','save','read','write',
           'dump','tofile','open','eval','exec','compile','globals','locals','getattr','setattr','delattr',
           'vars','input','breakpoint','format','format_map','builtins','importlib','pathlib'}


def reject(node, reason):
    # Send only a fixed reason code and line number, never source or exceptions.
    os.write(out, f'{reason} {getattr(node, "lineno", 0)}'.encode('ascii'))
    sys.exit(12)


def validate(source):
    tree = ast.parse(source)
    numpy_names = {a.asname or a.name for n in ast.walk(tree) if isinstance(n, ast.Import)
                   for a in n.names if a.name == 'numpy'}
    for i, n in enumerate(ast.walk(tree)):
        if i > 40000 or isinstance(n, (ast.ClassDef, ast.Global, ast.Nonlocal, ast.While,
                                      ast.With, ast.AsyncFunctionDef, ast.AsyncWith)):
            reject(n, 'construct')
        if isinstance(n, ast.Import) and any(a.name not in modules for a in n.names):
            reject(n, 'module')
        if isinstance(n, ast.ImportFrom) and (n.level or n.module not in modules):
            reject(n, 'module')
        if isinstance(n, ast.ImportFrom) and n.module == 'numpy':
            if any(a.name not in numeric for a in n.names):
                reject(n, 'numeric')
        if isinstance(n, ast.Attribute) and isinstance(n.value, ast.Name):
            if n.value.id in numpy_names and n.attr not in numeric:
                reject(n, 'numeric')
        if isinstance(n, (ast.Name, ast.Attribute, ast.alias)):
            key = n.id if isinstance(n, ast.Name) else n.attr if isinstance(n, ast.Attribute) else n.name
            if key.startswith('_') and key != '_' or key in blocked or key == '*':
                reject(n, 'identifier')
    return tree


try:
    tree = validate(sys.stdin.read(262145))
    if not tree.body:
        raise SyntaxError('empty')
    if isinstance(tree.body[-1], ast.Expr):
        tree.body[-1] = ast.Assign([ast.Name('result', ast.Store())], tree.body[-1].value)
        ast.fix_missing_locations(tree)
    # Parsing alone misses duplicate arguments and invalid statement scopes.
    program = compile(tree, '<dust>', 'exec')
except SyntaxError as error:
    kind = 'indent' if isinstance(error, IndentationError) else 'syntax'
    if 'never closed' in error.msg or 'unterminated' in error.msg:
        kind = 'unfinished'
    os.write(out, f'{kind} {error.lineno or 0} {error.offset or 0}'.encode('ascii'))
    sys.exit(11)
print('validated', file=sys.stderr, flush=True)
import bpy
import sand3d
import builtins

bpy.ops.wm.read_factory_settings(use_empty=True)


def program_import(name, globals=None, locals=None, fromlist=(), level=0):
    if level or name not in modules:
        raise ImportError
    if name == 'numpy':
        import numpy
        from types import SimpleNamespace
        return SimpleNamespace(**{k: getattr(numpy, k) for k in numeric})
    return builtins.__import__(name, globals, locals, fromlist, level)


env = {'__builtins__': {k: getattr(builtins, k) for k in safe}}
env['__builtins__']['__import__'] = program_import
defs = [n.name for n in tree.body if isinstance(n, ast.FunctionDef)]
calls = any(isinstance(c, ast.Call) for n in tree.body if not isinstance(n, ast.FunctionDef)
            for c in ast.walk(n))
start = time.monotonic()
print('executing', file=sys.stderr, flush=True)
try:
    exec(program, env)
    obj = env[defs[0]]() if defs and not calls else env.get('result')
except Exception:
    sys.exit(13)
end = time.monotonic()
print('exporting', file=sys.stderr, flush=True)
path = '/tmp/result.glb'
if obj is not None:
    sand3d.export(obj, path)
else:
    bpy.ops.export_scene.gltf(filepath=path, export_extras=True)
with os.fdopen(out, 'wb') as pipe, os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW), 'rb') as asset:
    pipe.write((json.dumps([end-start, time.monotonic()-end, resource.getrusage(0).ru_maxrss])+'\n').encode())
    pipe.write(asset.read(16 << 20))
os._exit(0)
