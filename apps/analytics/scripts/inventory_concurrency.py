"""Inventario AST de funciones propias: excluye cuerpos de funciones anidadas al contar operaciones."""
import ast
import json
import sys
from pathlib import Path


def own_nodes(node):
    for child in ast.iter_child_nodes(node):
        if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda)):
            continue
        yield child
        yield from own_nodes(child)


def inventory(root, include_all=False):
    output = []
    for file in sorted(Path(root).glob('*.py')):
        source = file.read_text(encoding='utf-8')
        tree = ast.parse(source)

        def visit(node, parents=()):
            qualified = parents
            if isinstance(node, (ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)):
                qualified = (*parents, node.name)
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                nodes = list(own_nodes(node))
                calls = [ast.unparse(n.func) for n in nodes if isinstance(n, ast.Call)]
                mechanisms = []
                if isinstance(node, ast.AsyncFunctionDef) and any(isinstance(n, ast.Await) for n in nodes):
                    mechanisms.append('async_await')
                for tag, tokens in {
                    'pool_procesos_configuracion': ['ProcessPoolExecutor'],
                    'envio_a_procesos': ['run_in_executor'],
                    'grupo_cpu_coordinado': ['execute_many'],
                    'concurrencia_async': ['asyncio.gather', 'asyncio.create_task'],
                    'proteccion_capacidad': ['slots.acquire', 'slots.release', 'asyncio.Semaphore', 'asyncio.shield'],
                    'bloqueo_jobs': ['asyncio.Lock'],
                }.items():
                    if any(any(token in call for token in tokens) for call in calls):
                        mechanisms.append(tag)
                if file.name == 'training.py' and node.name == 'fit_candidate_block':
                    mechanisms.append('calculo_ml_distribuido')
                if mechanisms or include_all:
                    output.append({'backend': 'FastAPI', 'file': f'apps/analytics/greenalert_analytics/{file.name}',
                        'function': '.'.join(qualified), 'start': node.lineno, 'end': node.end_lineno, 'mechanisms': mechanisms})
            for child in ast.iter_child_nodes(node):
                visit(child, qualified)
        visit(tree)
    return output


if __name__ == '__main__':
    print(json.dumps(inventory(sys.argv[1] if len(sys.argv) > 1 else '/app/greenalert_analytics', '--all' in sys.argv), ensure_ascii=False))
