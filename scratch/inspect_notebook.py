import json

notebook_path = r"C:\Users\KRATIKA\Downloads\rlvs-training.ipynb"
with open(notebook_path, "r", encoding="utf-8") as f:
    nb = json.load(f)

print(f"Total cells: {len(nb['cells'])}")
code_cells = [c for c in nb["cells"] if c["cell_type"] == "code"]
print(f"Code cells: {len(code_cells)}")

for i, cell in enumerate(code_cells):
    source = "".join(cell["source"])
    if len(source.strip()) > 0:
        print(f"\n--- Code Cell {i+1} ---")
        lines = source.split("\n")
        print("\n".join(lines[:15]))
        if len(lines) > 15:
            print("...")
