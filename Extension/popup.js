// Popup script para manejar la interfaz
class PopupController {
    constructor() {
        this.extractedData = {
            patient: null,
            studies: null
        };
        
        this.initializeEventListeners();
        this.updateDataPreview();
        this.updateExportButtons(); // Llama esto al inicio para deshabilitar los botones si no hay datos
        this.updateAutoFillButton(); // Llama esto al inicio para habilitar/deshabilitar el botón de auto-llenado
    }

    initializeEventListeners() {
        // Botón para extraer datos del paciente
        document.getElementById('extractPatientData').addEventListener('click', () => {
            this.extractPatientData();
        });

        // Botón para extraer estudios
        document.getElementById('extractStudies').addEventListener('click', () => {
            this.extractStudies();
        });

        // Botón para exportar CSV
        document.getElementById('exportCSV').addEventListener('click', () => {
            this.exportCSV();
        });

        // Botón para exportar XML
        document.getElementById('exportXML').addEventListener('click', () => {
            this.exportXML();
        });

        // Nuevo botón para auto-llenar
        document.getElementById('autoFillMac').addEventListener('click', () => {
            this.autoFillMacForm();
        });
    }

    async getCurrentTab() {
        return new Promise((resolve) => {
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                resolve(tabs[0]);
            });
        });
    }

    async sendMessageToContentScript(message) {
        const tab = await this.getCurrentTab();
        return new Promise((resolve) => {
            chrome.tabs.sendMessage(tab.id, message, (response) => {
                if (chrome.runtime.lastError) {
                    console.error("Error enviando mensaje:", chrome.runtime.lastError.message);
                    resolve({ success: false, error: chrome.runtime.lastError.message });
                } else {
                    resolve(response);
                }
            });
        });
    }

    showStatus(elementId, message, type = 'info') {
        const statusElement = document.getElementById(elementId);
        statusElement.textContent = message;
        statusElement.className = `status ${type}`;
        statusElement.style.display = 'block';
        
        // Ocultar después de 5 segundos si es éxito o info
        if (type === 'success' || type === 'info') {
            setTimeout(() => {
                statusElement.style.display = 'none';
            }, 5000);
        }
    }

    async extractPatientData() {
        const button = document.getElementById('extractPatientData');
        const originalText = button.textContent;
        
        try {
            button.textContent = 'Extrayendo...';
            button.disabled = true;
            
            const response = await this.sendMessageToContentScript({
                action: 'extractPatientData'
            });
            
            if (response.success) {
                this.extractedData.patient = response.data;
                this.showStatus('patientStatus', 
                    `Datos del paciente extraídos: ${Object.keys(response.data).length} campos`, 
                    'success'
                );
                this.updateDataPreview();
                this.updateExportButtons();
                this.updateAutoFillButton(); // Actualizar estado del botón de auto-llenado
            } else {
                this.showStatus('patientStatus', 
                    `Error: ${response.error}`, 
                    'error'
                );
            }
            
        } catch (error) {
            this.showStatus('patientStatus', 
                `Error: ${error.message}`, 
                'error'
            );
        } finally {
            button.textContent = originalText;
            button.disabled = false;
        }
    }

    async extractStudies() {
        const button = document.getElementById('extractStudies');
        const originalText = button.textContent;
        
        try {
            button.textContent = 'Extrayendo...';
            button.disabled = true;
            
            const response = await this.sendMessageToContentScript({
                action: 'extractStudies'
            });
            
            if (response.success) {
                this.extractedData.studies = response.data;
                this.showStatus('studiesStatus', 
                    `Estudios extraídos: ${response.data.length} elementos`, 
                    'success'
                );
                this.updateDataPreview();
                this.updateExportButtons();
                this.updateAutoFillButton(); // Actualizar estado del botón de auto-llenado
            } else {
                this.showStatus('studiesStatus', 
                    `Error: ${response.error}`, 
                    'error'
                );
            }
            
        } catch (error) {
            this.showStatus('studiesStatus', 
                `Error: ${error.message}`, 
                'error'
            );
        } finally {
            button.textContent = originalText;
            button.disabled = false;
        }
    }

    updateDataPreview() {
        const preview = document.getElementById('dataPreview');
        let content = '';
        
        if (this.extractedData.patient) {
            content += '=== DATOS DEL PACIENTE ===\n';
            Object.entries(this.extractedData.patient).forEach(([key, value]) => {
                content += `${key}: ${value}\n`;
            });
            content += '\n';
        }
        
        if (this.extractedData.studies && this.extractedData.studies.length > 0) {
            content += '=== ESTUDIOS ===\n';
            this.extractedData.studies.forEach((study, index) => {
                content += `${index + 1}. ${study}\n`;
            });
        }
        
        if (!content) {
            content = 'No hay datos extraídos';
        }
        
        preview.textContent = content;
    }

    updateExportButtons() {
        const hasPatient = this.extractedData.patient !== null && Object.keys(this.extractedData.patient).length > 0;
        const hasStudies = this.extractedData.studies !== null && this.extractedData.studies.length > 0;
        const canExport = hasPatient && hasStudies;
        
        document.getElementById('exportCSV').disabled = !canExport;
        document.getElementById('exportXML').disabled = !canExport;
    }

    updateAutoFillButton() {
        const hasPatient = this.extractedData.patient !== null && Object.keys(this.extractedData.patient).length > 0;
        const hasStudies = this.extractedData.studies !== null && this.extractedData.studies.length > 0;
        // El botón de auto-llenado solo debería habilitarse si hay datos y si estamos en la página correcta
        // La verificación de la URL se hará al momento de presionar el botón.
        document.getElementById('autoFillMac').disabled = !(hasPatient && hasStudies); 
    }

    async autoFillMacForm() {
        const button = document.getElementById('autoFillMac');
        const originalText = button.textContent;

        try {
            if (!this.extractedData.patient || Object.keys(this.extractedData.patient).length === 0 || 
                !this.extractedData.studies || this.extractedData.studies.length === 0) {
                this.showStatus('autoFillStatus', 'Error: Primero extrae los datos del paciente y estudios.', 'error');
                return;
            }

            button.textContent = 'Enviando a Auto-llenador...';
            button.disabled = true;

            // ID de la segunda extensión. DEBES CAMBIAR ESTO por el ID REAL de la extensión MAC AutoFiller
            const MAC_AUTOFILLER_EXTENSION_ID = "bpapgmakkdccpacnbeomnlakjjfmdbbp"; // <--- IMPORTANTE: CÁMBIALO

            // Enviar mensaje a la segunda extensión
            const response = await chrome.runtime.sendMessage(
                MAC_AUTOFILLER_EXTENSION_ID,
                { 
                    action: 'fillForm',
                    patientData: this.extractedData.patient, 
                    studiesData: this.extractedData.studies
                }
            );

            if (response && response.success) {
                this.showStatus('autoFillStatus', 'Datos enviados y auto-llenado iniciado en la otra extensión.', 'success');
            } else {
                this.showStatus('autoFillStatus', `Error al enviar datos para auto-llenar: ${response ? response.error : 'Extensión de auto-llenado no responde o no instalada.'}`, 'error');
            }

        } catch (error) {
            console.error("Error en autoFillMacForm (Extensión 1):", error);
            this.showStatus('autoFillStatus', 
                `Error general al enviar datos: ${error.message}`, 
                'error'
            );
        } finally {
            button.textContent = originalText;
            button.disabled = false;
        }
    }

    downloadFile(content, filename, mimeType) {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        
        chrome.downloads.download({
            url: url,
            filename: filename,
            saveAs: true
        }, (downloadId) => {
            if (chrome.runtime.lastError) {
                console.error('Error descargando archivo:', chrome.runtime.lastError);
                // Fallback: crear link de descarga
                const link = document.createElement('a');
                link.href = url;
                link.download = filename;
                link.click();
            }
            URL.revokeObjectURL(url);
        });
    }
}

// Inicializar cuando se carga el popup
document.addEventListener('DOMContentLoaded', () => {
    new PopupController();
});