// Capa única hacia Google Calendar (solo servidor). La usa solo el módulo `sync`.
export {
  CalendarClient,
  GoogleError,
  SyncTokenVencido,
  deEventoApi,
  type EventoCalendar,
  type Intervalo,
  type NuevoEvento,
  type PaginaDeCambios,
} from "./calendar";
export { getGoogleConfig, type GoogleConfig } from "./config";
