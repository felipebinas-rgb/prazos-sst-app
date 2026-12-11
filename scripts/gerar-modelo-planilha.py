# Gera public/modelo-importacao-colaboradores.xlsx (modelo usado pelo app e pelo tutorial).
# Uso: python3 scripts/gerar-modelo-planilha.py public/modelo-importacao-colaboradores.xlsx
import sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation

wb = Workbook()
ws = wb.active
ws.title = 'Colaboradores'
amarelo = PatternFill('solid', fgColor='F5C400')
cinza = PatternFill('solid', fgColor='F1EFEA')
borda = Border(bottom=Side(style='thin', color='BBBBBB'))
cab = ['Nome', 'CPF', 'Função', 'Empresa']
ws.append(cab)
for c in ws[1]:
    c.font = Font(bold=True, size=12); c.fill = amarelo; c.alignment = Alignment(vertical='center')
ws.row_dimensions[1].height = 24
exemplos = [
    ['(exemplo) Maria da Silva', '123.456.789-09', 'Pedreiro', ''],
    ['(exemplo) João Pereira', '987.654.321-00', 'Eletricista', 'Alfa Elétrica Ltda'],
    ['(exemplo) Ana Souza', '', 'Servente', ''],
]
for l in exemplos:
    ws.append(l)
for r in range(2, 5):
    for c in ws[r]:
        c.font = Font(italic=True, color='777777'); c.fill = cinza
for i, w in enumerate([38, 18, 26, 32], start=1):
    ws.column_dimensions['ABCD'[i - 1]].width = w
for r in range(2, 1003):
    ws.cell(r, 2).number_format = '@'  # CPF como texto (não perde o zero à esquerda)
ws.freeze_panes = 'A2'
dv = DataValidation(type='textLength', operator='lessThanOrEqual', formula1='14', allow_blank=True,
                    errorTitle='CPF', error='Digite o CPF com 11 números (com ou sem pontos e traço).', showErrorMessage=True)
ws.add_data_validation(dv); dv.add('B2:B1002')

ins = wb.create_sheet('Instruções')
linhas = [
    ('Como preencher a planilha de colaboradores', 'titulo'),
    ('', None),
    ('1. Preencha uma linha por colaborador na aba "Colaboradores", a partir da linha 5 (abaixo dos exemplos).', None),
    ('2. As 3 linhas cinzas que começam com "(exemplo)" são ignoradas na importação. Pode apagar ou deixar.', None),
    ('', None),
    ('Colunas', 'sub'),
    ('Nome (obrigatório): nome completo do colaborador.', None),
    ('CPF (recomendado): com ou sem pontos e traço. O app recusa CPF inválido e CPF já cadastrado ou repetido na planilha.', None),
    ('Função (obrigatório): precisa estar escrita igual a uma função cadastrada no DocUpdate (Matrizes e prazos › Função).', None),
    ('     É a função que define quais documentos serão exigidos do colaborador.', None),
    ('Empresa (opcional): vazio = a sua própria empresa. Para contratada, escreva o nome igual ao cadastro em Cadastros › Empresas.', None),
    ('     Empresa não encontrada: o colaborador entra na sua empresa e a prévia avisa.', None),
    ('', None),
    ('Importar', 'sub'),
    ('No DocUpdate: Cadastros › Equipe › Importar planilha › Escolher planilha.', None),
    ('Antes de gravar aparece a prévia linha a linha: ✔ entra, ⚠ entra com ajuste, ✖ não entra (com o motivo).', None),
    ('Aceita Excel (.xlsx) ou CSV, até 1.000 linhas por vez. A obra de cada colaborador é escolhida depois, no app.', None),
    ('Usuário de contratada: todos os colaboradores entram na empresa dele, qualquer que seja a coluna Empresa.', None),
]
for i, (t, est) in enumerate(linhas, start=1):
    c = ins.cell(i, 1, t)
    c.alignment = Alignment(wrap_text=False, vertical='center')
    if est == 'titulo': c.font = Font(bold=True, size=15)
    elif est == 'sub': c.font = Font(bold=True, size=12)
    else: c.font = Font(size=11)
ins.column_dimensions['A'].width = 130
wb.active = 0
wb.save(sys.argv[1])
