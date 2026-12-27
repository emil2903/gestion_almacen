"""
Script opcional para automatizar la descarga del reporte de inventario del ERP
(ASP.NET WebForms) usando Playwright y enviarlo a Google Apps Script.

Uso previo (una sola vez para grabar los selectores reales):
    pip install -r requirements.txt
    playwright install chromium
    playwright codegen http://<IP_ERP_INTERNO>/ERP/
"""

import datetime
import os
import pandas as pd
import requests
from dotenv import load_dotenv
from playwright.sync_api import sync_playwright

load_dotenv()

ERP_URL = os.environ["ERP_URL"]
REPORTE_URL = os.environ["ERP_REPORTE_URL"]
ERP_USER = os.environ["ERP_USER"]
ERP_PASS = os.environ["ERP_PASS"]
SHEETS_URL = os.environ["SHEETS_WEBAPP_URL"]
API_KEY = os.environ["API_KEY_SAP"]


def exportar_y_enviar() -> None:
    fecha_hoy = datetime.date.today().strftime("%d/%m/%Y")

    with sync_playwright() as p:
        # Cambiar a headless=False durante pruebas visuales
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(accept_downloads=True)
        page = context.new_page()

        page.goto(ERP_URL, wait_until="networkidle")

        # --- PEGAR AQUÍ LOS PASOS DE LOGIN GRABADOS POR `playwright codegen` ---
        # page.locator("#txtUsuario").fill(ERP_USER)
        # page.locator("#txtPassword").fill(ERP_PASS)
        # page.get_by_role("button", name="Ingresar").click()
        # page.wait_for_load_state("networkidle")

        page.goto(REPORTE_URL, wait_until="networkidle")

        # --- PEGAR AQUÍ LOS SELECTORES DE FILTROS GRABADOS POR `codegen` ---
        # 1. Fecha Hasta -> fecha_hoy (DD/MM/YYYY)
        # 2. Con Stock -> SI
        # 3. Almacenes -> 13, 14, 17, 19, 22
        # 4. Grupo Articulo -> Seleccionar todos
        # 5. Tipo -> Resumido
        # 6. Click en "Mostrar Reporte"

        with page.expect_download(timeout=120000) as download_info:
            raise NotImplementedError("Reemplaza esta línea con el clic al botón Exportar CSV.")

        download = download_info.value
        archivo = os.path.join(os.getcwd(), "ultimo_reporte_sap.csv")
        download.save_as(archivo)
        browser.close()

    df = pd.read_csv(archivo, dtype=str).fillna("")
    filas = [df.columns.tolist()] + df.values.tolist()

    resp = requests.post(
        SHEETS_URL,
        json={
            "accion": "actualizar_sap",
            "api_key": API_KEY,
            "fecha_reporte": fecha_hoy,
            "filas": filas,
        },
        timeout=120,
    )
    resp.raise_for_status()
    print(resp.status_code, resp.text)


if __name__ == "__main__":
    exportar_y_enviar()
