// Popup script para manejar la interfaz
class PopupController {
    constructor() {
        this.extractedData = {
            patient: null,
            studies: null
        };
        
        this.initializeEventListeners();
        this.updateDataPreview();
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
        
        // Ocultar después de 5 segundos si es éxito
        if (type === 'success') {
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
        const hasPatient = this.extractedData.patient !== null;
        const hasStudies = this.extractedData.studies !== null && this.extractedData.studies.length > 0;
        const canExport = hasPatient && hasStudies;
        
        document.getElementById('exportCSV').disabled = !canExport;
        document.getElementById('exportXML').disabled = !canExport;
    }

    async exportCSV() {
        try {
            const response = await this.sendMessageToContentScript({
                action: 'generateCSV'
            });
            
            if (response.success) {
                this.downloadFile(response.data, 'datos_paciente.csv', 'text/csv');
            } else {
                alert(`Error generando CSV: ${response.error}`);
            }
        } catch (error) {
            alert(`Error: ${error.message}`);
        }
    }

    async exportXML() {
        try {
            const response = await this.sendMessageToContentScript({
                action: 'generateXML'
            });
            
            if (response.success) {
                this.downloadFile(response.data, 'datos_paciente.xml', 'application/xml');
            } else {
                alert(`Error generando XML: ${response.error}`);
            }
        } catch (error) {
            alert(`Error: ${error.message}`);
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