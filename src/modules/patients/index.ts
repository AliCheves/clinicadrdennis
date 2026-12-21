// Puerta única del módulo patients (ADR-0001). Solo este módulo lee o escribe el DUI.
export {
  buscarPacientes,
  fichaPaciente,
  formatearTelefono,
  normalizarBusqueda,
  revelarDui,
  type CitaDePaciente,
  type FichaPaciente,
  type PacienteResumen,
} from "./queries";
export {
  pacientesPorTelefono,
  registrarPaciente,
  validarCorreo,
  validarDui,
  validarNacimiento,
  validarNombre,
  type NuevoPaciente,
  type PacienteDeTelefono,
  type ResultadoAlta,
} from "./registro";
