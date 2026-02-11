// Content script mejorado para extraer datos del DOM
class MedicalDataExtractor {
    constructor() {
        this.patientData = null;
        this.studiesData = [];
        this.extractionLog = [];
    }

    // Registra intentos de extracción para debugging
    logExtraction(field, method, success, value = null) {
        this.extractionLog.push({
            field,
            method,
            success,
            value,
            timestamp: Date.now()
        });
    }

    // Extrae datos del paciente
    extractPatientData() {
        try {
            const patientData = {};
            
            // Buscar nombre del paciente
            const nameElement = document.querySelector('span.person-info-main.ng-binding.ng-scope');
            if (nameElement) {
                patientData.nombre = nameElement.textContent.trim();
                this.logExtraction('nombre', 'person-info-main', true, patientData.nombre);
            }
            
            // Buscar todos los spans con id="info" y extraer datos por orden
            const infoElements = document.querySelectorAll('span#info.ng-binding.ng-scope');
            
            // Mapear los elementos encontrados a los campos esperados
            const fieldMapping = ['fechaNacimiento', 'sexo', 'atencion', 'sectorOrigen'];
            
            infoElements.forEach((element, index) => {
                if (index < fieldMapping.length) {
                    const fieldName = fieldMapping[index];
                    const value = element.textContent.trim();
                    if (value) {
                        patientData[fieldName] = value;
                        this.logExtraction(fieldName, 'info-elements', true, value);
                    }
                }
            });
            
            // Buscar campos adicionales por texto circundante
            this.extractAdditionalFields(patientData);
            
            // Extraer médico y convenio usando los nuevos selectores
            this.extractMedicoFromGrid(patientData);
            this.extractConvenioFromGrid(patientData);
            
            this.patientData = patientData;
            return patientData;
            
        } catch (error) {
            console.error('Error extrayendo datos del paciente:', error);
            throw error;
        }
    }

    // Extrae médico desde la grilla usando los selectores específicos
    extractMedicoFromGrid(patientData) {
        const medicoSelectors = [
            'div.slick-cell.l10.r10', // Selector específico que proporcionaste
            'div[class*="slick-cell"][class*="l10"][class*="r10"]', // Selector más flexible
            'div.slick-cell.l10', // Selector parcial de respaldo
        ];

        for (const selector of medicoSelectors) {
            try {
                const cells = document.querySelectorAll(selector);
                
                for (const cell of cells) {
                    const contentWrapper = cell.querySelector('div.datagrid-cell-content-wrapper');
                    if (contentWrapper) {
                        const span = contentWrapper.querySelector('span');
                        if (span && span.textContent.trim()) {
                            const medicoText = span.textContent.trim();
                            
                            // Validar que parece un nombre de médico
                            if (this.isLikelyDoctorName(medicoText)) {
                                patientData.medicoSolicitante = medicoText;
                                this.logExtraction('medicoSolicitante', `grid-${selector}`, true, medicoText);
                                return; // Salir al encontrar el primer resultado válido
                            }
                        }
                    }
                }
            } catch (error) {
                this.logExtraction('medicoSolicitante', `grid-${selector}`, false, error.message);
                continue; // Continuar con el siguiente selector
            }
        }

        // Si no encontró nada, usar el método original como respaldo
        if (!patientData.medicoSolicitante) {
            this.extractMedicoAndConvenio(patientData);
        }
    }

    // Extrae convenio desde la grilla usando los selectores específicos
    extractConvenioFromGrid(patientData) {
        const convenioSelectors = [
            'div.slick-cell.l9.r9', // Selector específico que proporcionaste
            'div[class*="slick-cell"][class*="l9"][class*="r9"]', // Selector más flexible
            'div.slick-cell.l9', // Selector parcial de respaldo
        ];

        for (const selector of convenioSelectors) {
            try {
                const cells = document.querySelectorAll(selector);
                
                for (const cell of cells) {
                    const contentWrapper = cell.querySelector('div.datagrid-cell-content-wrapper');
                    if (contentWrapper) {
                        const span = contentWrapper.querySelector('span');
                        if (span && span.textContent.trim()) {
                            const convenioText = span.textContent.trim();
                            
                            // Validar que parece un nombre de convenio/aseguradora
                            if (this.isLikelyConvenioName(convenioText)) {
                                patientData.convenio = convenioText;
                                this.logExtraction('convenio', `grid-${selector}`, true, convenioText);
                                return; // Salir al encontrar el primer resultado válido
                            }
                        }
                    }
                }
            } catch (error) {
                this.logExtraction('convenio', `grid-${selector}`, false, error.message);
                continue; // Continuar con el siguiente selector
            }
        }

        // Si no encontró nada, usar el método original como respaldo
        if (!patientData.convenio) {
            this.extractMedicoAndConvenio(patientData);
        }
    }

    // Validar si un texto parece ser nombre de médico
    isLikelyDoctorName(text) {
        // Verificaciones básicas
        if (!text || text.length < 3 || text.length > 100) {
            return false;
        }

        // Patrones comunes en nombres de médicos
        const doctorPatterns = [
            /^[A-ZÁÉÍÓÚ][a-záéíóú]+ [A-ZÁÉÍÓÚ][a-záéíóú]+/, // Formato nombre apellido
            /^DR\.?\s+/i, // Empieza con DR.
            /^DRA\.?\s+/i, // Empieza con DRA.
            /^DOCTOR/i, // Empieza con DOCTOR
            /^DOCTORA/i // Empieza con DOCTORA
        ];

        // Verificar si coincide con algún patrón
        const matchesPattern = doctorPatterns.some(pattern => pattern.test(text));
        
        // Verificar que no sea solo números o texto administrativo
        const isNotAdministrative = !/(^[0-9]+$|SISTEMA|ADMIN|TEST|NULL|UNDEFINED)/i.test(text);
        
        // Verificar que tenga al menos una letra mayúscula (nombres propios)
        const hasCapitalLetter = /[A-ZÁÉÍÓÚ]/.test(text);

        return matchesPattern && isNotAdministrative && hasCapitalLetter;
    }

    // Validar si un texto parece ser nombre de convenio/aseguradora
    isLikelyConvenioName(text) {
        // Verificaciones básicas
        if (!text || text.length < 3 || text.length > 100) {
            return false;
        }

        // Patrones comunes en nombres de convenios
        const convenioKeywords = [
            'publico', 'general', 'particular', 'privado', 'seguro', 'seguros',
            'medico', 'salud', 'clinica', 'hospital', 'eps', 'prepaga',
            'aseguradora', 'mutual', 'obra', 'social', 'isapre', 'fonasa'
        ];

        const lowerText = text.toLowerCase();
        
        // Verificar si contiene palabras clave de convenios
        const containsConvenioKeyword = convenioKeywords.some(keyword => 
            lowerText.includes(keyword)
        );
        
        // Verificar que no sea solo números o texto administrativo
        const isNotAdministrative = !/(^[0-9]+$|SISTEMA|ADMIN|TEST|NULL|UNDEFINED)/i.test(text);
        
        // Aceptar si contiene keywords o si parece nombre de entidad
        const seemsLikeEntity = /^[A-ZÁÉÍÓÚ][a-záéíóú\s]+/.test(text);

        return (containsConvenioKeyword || seemsLikeEntity) && isNotAdministrative;
    }

    // Método original mantenido como respaldo
    extractAdditionalFields(patientData) {
        // Mapeo específico de etiquetas a nombres de campos
        const fieldMappings = {
            'Atención': 'atencion',
            'Sexo': 'sexo', 
            'Nacimiento': 'fechaNacimiento',
            'Sector - Cama': 'sectorOrigen',
            'Médico': 'medicoSolicitante',
            'Convenio': 'convenio',
            'Aseguradora': 'convenio'
        };

        // Buscar todos los divs con clase person-bar-field
        const personBarFields = document.querySelectorAll('div.person-bar-field');
        
        personBarFields.forEach(fieldDiv => {
            // Obtener la etiqueta del campo
            const labelElement = fieldDiv.querySelector('span.person-bar-field-label');
            if (!labelElement) return;
            
            const labelText = labelElement.textContent.trim();
            
            // Verificar si tenemos un mapeo para esta etiqueta
            const fieldKey = fieldMappings[labelText];
            if (!fieldKey) return;
            
            // Buscar el span con id="info" dentro de este campo específico
            const infoSpan = fieldDiv.querySelector('span#info.ng-binding.ng-scope');
            if (infoSpan && infoSpan.textContent.trim()) {
                patientData[fieldKey] = infoSpan.textContent.trim();
                this.logExtraction(fieldKey, 'person-bar-field', true, patientData[fieldKey]);
            }
        });

        // Método de respaldo: buscar por IDs específicos si los anteriores fallan
        this.extractBySpecificIds(patientData);
    }

    // Método de respaldo usando IDs específicos del sistema
    extractBySpecificIds(patientData) {
        const idMappings = {
            'NR_ATENDIMENTO': 'atencion',
            'DS_SEXO': 'sexo',
            'DT_NASCIMENTO': 'fechaNacimiento', 
            'DS_UNIDADE': 'sectorOrigen'
        };

        Object.entries(idMappings).forEach(([elementId, fieldKey]) => {
            // Solo extraer si no tenemos el dato ya
            if (!patientData[fieldKey]) {
                const element = document.getElementById(elementId);
                if (element) {
                    // Buscar el span con id="info" dentro del elemento padre
                    const parentDiv = element.closest('.person-bar-field-info-text');
                    if (parentDiv) {
                        const infoSpan = parentDiv.querySelector('span#info');
                        if (infoSpan && infoSpan.textContent.trim()) {
                            patientData[fieldKey] = infoSpan.textContent.trim();
                            this.logExtraction(fieldKey, 'specific-id', true, patientData[fieldKey]);
                        }
                    }
                }
            }
        });
    }

    // Método original mantenido como respaldo final
    extractMedicoAndConvenio(patientData) {
        // Buscar médico solicitante
        if (!patientData.medicoSolicitante) {
            const xpath = `//span[contains(@class, 'person-bar-field-label') and contains(text(), 'Médico ejecutor')]`;
            const result = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
            
            if (result.singleNodeValue) {
                const fieldDiv = result.singleNodeValue.closest('div.person-bar-field');
                if (fieldDiv) {
                    const infoSpan = fieldDiv.querySelector('span#info.ng-binding.ng-scope');
                    if (infoSpan && infoSpan.textContent.trim()) {
                        patientData.medicoSolicitante = infoSpan.textContent.trim();
                        this.logExtraction('medicoSolicitante', 'xpath-backup', true, patientData.medicoSolicitante);
                    }
                }
            }
        }

        // Buscar convenio/aseguradora
        if (!patientData.convenio) {
            const convenioXpath = `//span[contains(@class, 'person-bar-field-label') and (contains(text(), 'Convenio') or contains(text(), 'Seguro') or contains(text(), 'Aseguradora'))]`;
            const result = document.evaluate(convenioXpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
            
            if (result.singleNodeValue) {
                const fieldDiv = result.singleNodeValue.closest('div.person-bar-field');
                if (fieldDiv) {
                    const infoSpan = fieldDiv.querySelector('span#info.ng-binding.ng-scope');
                    if (infoSpan && infoSpan.textContent.trim()) {
                        patientData.convenio = infoSpan.textContent.trim();
                        this.logExtraction('convenio', 'xpath-backup', true, patientData.convenio);
                    }
                }
            }
        }
    }

    // Resto de métodos originales mantenidos...
    extractStudies() {
        try {
            const studies = [];
            
            // Buscar divs con clase que contenga "slick-cell l13 r13"
            const studyCells = document.querySelectorAll('div.slick-cell.l13.r13');
            
            studyCells.forEach(cell => {
                // Buscar el span dentro del div de contenido
                const contentWrapper = cell.querySelector('div.datagrid-cell-content-wrapper');
                if (contentWrapper) {
                    const span = contentWrapper.querySelector('span');
                    if (span && span.textContent.trim()) {
                        const studyName = span.textContent.trim();
                        if (studyName && !studies.includes(studyName)) {
                            studies.push(studyName);
                        }
                    }
                }
            });
            
            // Método alternativo: buscar por estructura más general
            if (studies.length === 0) {
                const alternativeStudies = this.extractStudiesAlternative();
                studies.push(...alternativeStudies);
            }
            
            this.studiesData = studies;
            return studies;
            
        } catch (error) {
            console.error('Error extrayendo estudios:', error);
            throw error;
        }
    }

    // Método alternativo para extraer estudios
    extractStudiesAlternative() {
        const studies = [];
        
        // Buscar cualquier div que contenga "slick-cell" y tenga spans
        const cells = document.querySelectorAll('div[class*="slick-cell"]');
        
        cells.forEach(cell => {
            const spans = cell.querySelectorAll('span');
            spans.forEach(span => {
                const text = span.textContent.trim();
                // Filtrar textos que parezcan nombres de estudios médicos
                if (text && text.length > 3 && !studies.includes(text)) {
                    // Verificar si parece un nombre de estudio
                    if (this.isLikelyStudyName(text)) {
                        studies.push(text);
                    }
                }
            });
        });
        
        return studies;
    }

    // Determina si un texto parece ser nombre de estudio médico
    isLikelyStudyName(text) {
        // Palabras comunes en nombres de estudios médicos
        const medicalKeywords = [
            'perfil', 'paquete', 'gasometria', 'hemograma', 'biometria',
            'quimica', 'hepatico', 'renal', 'cardiaco', 'tiroideo',
            'glucosa', 'creatinina', 'urea', 'colesterol', 'trigliceridos',
            'proteinas', 'albumina', 'bilirrubina', 'transaminasas',
            'fosfatasa', 'amilasa', 'lipasa', 'pcr', 'vsg', 'procalcitonina',
            'cultivo', 'antibiograma', 'examen', 'analisis', 'prueba',
            'determinacion', 'dosificacion', 'cuantificacion'
        ];
        
        const lowerText = text.toLowerCase();
        
        // Verificar si contiene palabras médicas comunes
        const containsMedicalTerm = medicalKeywords.some(keyword => 
            lowerText.includes(keyword)
        );
        
        // Verificar longitud razonable y que no sea solo números
        const isReasonableLength = text.length > 3 && text.length < 100;
        const isNotOnlyNumbers = !/^\d+$/.test(text);
        
        return containsMedicalTerm && isReasonableLength && isNotOnlyNumbers;
    }

    // Generar reporte de extracción para debugging
    getExtractionReport() {
        return {
            totalAttempts: this.extractionLog.length,
            successfulExtractions: this.extractionLog.filter(log => log.success).length,
            failedExtractions: this.extractionLog.filter(log => !log.success).length,
            extractionDetails: this.extractionLog
        };
    }

    // Genera CSV con los datos extraídos
    generateCSV() {
        if (!this.patientData || this.studiesData.length === 0) {
            throw new Error('No hay datos suficientes para generar CSV');
        }

        const csvLines = [];
        
        // Headers
        csvLines.push('Campo,Valor');
        
        // Datos del paciente
        Object.entries(this.patientData).forEach(([key, value]) => {
            csvLines.push(`${key},"${value}"`);
        });
        
        // Estudios
        csvLines.push('Estudios,' + this.studiesData.map(study => `"${study}"`).join(','));
        
        return csvLines.join('\n');
    }

    // Genera XML con los datos extraídos
    generateXML() {
        if (!this.patientData || this.studiesData.length === 0) {
            throw new Error('No hay datos suficientes para generar XML');
        }

        let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
        xml += '<paciente>\n';
        
        // Datos del paciente
        Object.entries(this.patientData).forEach(([key, value]) => {
            xml += `  <${key}>${this.escapeXML(value)}</${key}>\n`;
        });
        
        // Estudios
        xml += '  <estudios>\n';
        this.studiesData.forEach(study => {
            xml += `    <estudio>${this.escapeXML(study)}</estudio>\n`;
        });
        xml += '  </estudios>\n';
        xml += '</paciente>';
        
        return xml;
    }

    // Escapa caracteres especiales para XML
    escapeXML(text) {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // Obtiene resumen de datos extraídos
    getDataSummary() {
        return {
            patientData: this.patientData,
            studiesData: this.studiesData,
            patientFieldsCount: this.patientData ? Object.keys(this.patientData).length : 0,
            studiesCount: this.studiesData.length,
            extractionReport: this.getExtractionReport()
        };
    }
}

// Crear instancia global del extractor
const medicalExtractor = new MedicalDataExtractor();

// Escuchar mensajes desde popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    try {
        switch (request.action) {
            case 'extractPatientData':
                const patientData = medicalExtractor.extractPatientData();
                sendResponse({ success: true, data: patientData });
                break;
                
            case 'extractStudies':
                const studies = medicalExtractor.extractStudies();
                sendResponse({ success: true, data: studies });
                break;
                
            case 'generateCSV':
                const csvData = medicalExtractor.generateCSV();
                sendResponse({ success: true, data: csvData });
                break;
                
            case 'generateXML':
                const xmlData = medicalExtractor.generateXML();
                sendResponse({ success: true, data: xmlData });
                break;
                
            case 'getDataSummary':
                const summary = medicalExtractor.getDataSummary();
                sendResponse({ success: true, data: summary });
                break;
                
            case 'getExtractionReport':
                const report = medicalExtractor.getExtractionReport();
                sendResponse({ success: true, data: report });
                break;
                
            default:
                sendResponse({ success: false, error: 'Acción no reconocida' });
        }
    } catch (error) {
        console.error('Error en content script:', error);
        sendResponse({ success: false, error: error.message });
    }
    
    return true; // Mantener el canal abierto para respuesta asíncrona
});