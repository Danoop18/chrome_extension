// background or content script to automate filling out the MAC web form based on extracted data
async function autoFillMacForm() {
    function waitForSelector(selector, timeout = 5000) {
        return new Promise((resolve, reject) => {
            const interval = 100;
            const maxTries = timeout / interval;
            let tries = 0;
            const timer = setInterval(() => {
                const el = document.querySelector(selector);
                if (el) {
                    clearInterval(timer);
                    resolve(el);
                } else if (++tries >= maxTries) {
                    clearInterval(timer);
                    reject(new Error(`Timeout waiting for selector: ${selector}`));
                }
            }, interval);
        });
    }

    function fillInput(selector, value) {
        const el = document.querySelector(selector);
        if (el) {
            el.value = value;
            el.dispatchEvent(new Event('input', { bubbles: true }));
        }
    }

    function selectDropdownByText(selector, text) {
        const select = document.querySelector(selector);
        if (select) {
            const options = Array.from(select.options);
            const option = options.find(o => o.textContent.trim().toLowerCase() === text.trim().toLowerCase());
            if (option) {
                select.value = option.value;
                select.dispatchEvent(new Event('change', { bubbles: true }));
            }
        }
    }

    const { patientData, studiesData } = await chrome.runtime.sendMessage({ action: 'getDataSummary' }).then(r => r.data);

    // Paso 1: Llenar nombre y apellidos
    fillInput('#admision-pacientes-form\\:nombre', patientData.nombre.split(' ')[0]);
    fillInput('#admision-pacientes-form\\:paterno', patientData.nombre.split(' ')[1] || '');
    fillInput('#admision-pacientes-form\\:materno', patientData.nombre.split(' ')[2] || '');

    // Paso 2: Buscar paciente
    document.querySelector('#admision-pacientes-form\\:botonBuscar')?.click();
    await new Promise(r => setTimeout(r, 5000));

    const pacienteYaRegistrado = document.querySelector('div.ui-datatable-header');

    if (pacienteYaRegistrado && pacienteYaRegistrado.textContent.includes('Pacientes Registrados')) {
        alert('Seleccione paciente ya registrado...');
        return;
    } else {
        // Paso 3: Registrar nuevo paciente
        document.querySelector('#admision-pacientes-form\\:j_idt1828')?.click();
        await waitForSelector('#admision-form\\:pacienteSexo_input');

        // Paso 4: Seleccionar sexo
        const sexoVal = patientData.sexo.toLowerCase().startsWith('f') ? '2' : '1';
        document.querySelector('#admision-form\\:pacienteSexo_input').value = sexoVal;
        document.querySelector('#admision-form\\:pacienteSexo_input').dispatchEvent(new Event('change', { bubbles: true }));

        // Paso 5: Ingresar fecha de nacimiento
        fillInput('#admision-form\\:pacienteFDN_input', patientData.fechaNacimiento);

        // Paso 6: Continuar
        document.querySelector('#admision-form\\:j_idt1916')?.click();
        await new Promise(r => setTimeout(r, 5000));

        // Paso 7: Seleccionar convenio
        selectDropdownByText('#admisionlab-form\\:pacienteEmpresa_input', patientData.convenio);

        // Paso 8: Seleccionar médico
        fillInput('#admisionlab-form\\:Doctor_filter', patientData.medicoSolicitante);
        document.querySelector('#admisionlab-form\\:Doctor_filter').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

        // Paso 9: Guardar y continuar
        document.querySelector('#admisionlab-form\\:Guardar')?.click();
    }
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'autoFillMac') {
        autoFillMacForm()
            .then(() => sendResponse({ success: true }))
            .catch(err => sendResponse({ success: false, error: err.message }));
        return true; // Keep the message channel open for async response
    }
});
