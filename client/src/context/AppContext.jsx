import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  IS_STATIC_DEMO,
  apiGet,
  apiPatch,
  apiPost,
  getStoredToken,
  setStoredToken,
} from '../api/client';

const AppContext = createContext(null);

const STORAGE_KEY_AMBITO = 'techmate_ambito';
const DEFAULT_ORG_ID = 'org_fvg_demo';
const DEFAULT_ORG_NAME = 'Officina & Impianti FVG Demo';

export const DEMO_ACCOUNTS = {
  admin: {
    email: 'admin@techmate.it',
    password: 'admin123',
    label: 'Admin Piattaforma',
    description: 'Aggiunge dispositivi al catalogo, carica datasheet ufficiali e procedure.',
  },
  domestico: {
    email: 'marco.bianchi@casa.local',
    password: 'casa123',
    label: 'Utente Domestico (Marco Bianchi)',
    description: 'Sceglie i propri dispositivi dal catalogo, esegue diagnosi e condivide soluzioni.',
  },
  operatore: {
    email: 'luca.ferri@officinafvg.demo',
    password: 'operatore123',
    label: 'Operatore Aziendale (Luca Ferri)',
    description: 'Diagnosi guidata su macchinari, QR code e risposta ad allarmi PLC.',
  },
  esperto: {
    email: 'elena.deluca@officinafvg.demo',
    password: 'esperto123',
    label: 'Esperto Aziendale (Ing. Elena De Luca)',
    description: 'Pannello Esperto: dritte senior, validazione procedure e datasheet aziendali.',
  },
};

export const PLC_ALERT_PRESETS = [
  {
    id: 'temp',
    label: 'E-TEMP-01 • Sovratemperatura Pompa C-01 (84°C)',
    payload: {
      device_id: 4,
      codice_errore: 'E-TEMP-01',
      valore_sensore: '84°C',
      messaggio: 'Sovratemperatura circuito raffreddamento',
      livello: 'allarme',
    },
  },
  {
    id: 'flow',
    label: 'E-FLOW-02 • Basso flusso filtro Pompa C-01 (12 L/min)',
    payload: {
      device_id: 4,
      codice_errore: 'E-FLOW-02',
      valore_sensore: '12 L/min',
      messaggio: 'Portata circuito raffreddamento sotto soglia minima',
      livello: 'pre_allarme',
    },
  },
  {
    id: 'el',
    label: 'E-EL-09 • Anomalia quadro elettrico 400V (Alto Rischio)',
    payload: {
      device_id: 4,
      codice_errore: 'E-EL-09',
      valore_sensore: '400V FAULT',
      messaggio: 'Anomalia quadro elettrico sotto tensione su inverter pompa',
      livello: 'allarme',
    },
  },
];

export function AppProvider({ children }) {
  const [ambito, setAmbito] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY_AMBITO);
    return saved === 'aziendale' ? 'aziendale' : 'domestico';
  });

  const [authUser, setAuthUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [organizationName, setOrganizationName] = useState(DEFAULT_ORG_NAME);
  const [activeAlerts, setActiveAlerts] = useState([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [simulatingAlert, setSimulatingAlert] = useState(false);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);

  // Ripristina sessione autenticata dal token salvato (se valido)
  useEffect(() => {
    let active = true;
    const token = getStoredToken();
    if (!token) {
      setAuthLoading(false);
      return;
    }

    apiGet('/api/auth/me')
      .then((data) => {
        if (!active) return;
        setAuthUser(data.user);
        if (data.organization?.nome) setOrganizationName(data.organization.nome);
        if (data.user.ruolo === 'operatore' || data.user.ruolo === 'esperto') {
          setAmbito('aziendale');
        } else if (data.user.ruolo === 'domestico') {
          setAmbito('domestico');
        }
      })
      .catch(() => {
        if (!active) return;
        setStoredToken('');
        setAuthUser(null);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_AMBITO, ambito);
  }, [ambito]);

  const login = useCallback(async (email, password, ruolo) => {
    const payload = ruolo ? { email, password, ruolo } : { email, password };
    const data = await apiPost('/api/auth/login', payload);
    setStoredToken(data.token);
    setAuthUser(data.user);
    if (data.organization?.nome) setOrganizationName(data.organization.nome);
    if (data.user.ruolo === 'operatore' || data.user.ruolo === 'esperto') {
      setAmbito('aziendale');
    } else if (data.user.ruolo === 'domestico') {
      setAmbito('domestico');
    }
    return data.user;
  }, []);

  const registerDomestic = useCallback(async ({ nome, email, password }) => {
    const data = await apiPost('/api/auth/register', { nome, email, password });
    setStoredToken(data.token);
    setAuthUser(data.user);
    setAmbito('domestico');
    return data.user;
  }, []);

  const loginAsDemoRole = useCallback(
    async (roleKey) => {
      const account = DEMO_ACCOUNTS[roleKey];
      if (!account) throw new Error('Profilo demo sconosciuto.');
      return login(account.email, account.password);
    },
    [login]
  );

  const logout = useCallback(() => {
    setStoredToken('');
    setAuthUser(null);
    setActiveAlerts([]);
    setUnreadMessagesCount(0);
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    if (!authUser) {
      setUnreadMessagesCount(0);
      return;
    }
    try {
      const res = await apiGet('/api/messages/unread-count');
      setUnreadMessagesCount(Number(res.unread_count) || 0);
    } catch {
      // ignore
    }
  }, [authUser]);

  useEffect(() => {
    if (!authUser) {
      setUnreadMessagesCount(0);
      return;
    }
    refreshUnreadCount();
    const timer = setInterval(refreshUnreadCount, 12000);
    return () => clearInterval(timer);
  }, [authUser, refreshUnreadCount]);

  const ruolo = authUser?.ruolo || (ambito === 'aziendale' ? 'operatore' : 'domestico');
  const isAuthenticated = Boolean(authUser);
  const isAdmin = authUser?.ruolo === 'admin';
  const isEsperto = authUser?.ruolo === 'esperto';
  const isOperatore = authUser?.ruolo === 'operatore';
  const isDomestico = authUser?.ruolo === 'domestico';
  const organizationId =
    ambito === 'aziendale'
      ? authUser?.organization_id || DEFAULT_ORG_ID
      : null;

  const currentUser = useMemo(() => authUser, [authUser]);

  const canAccessCorporateAlerts =
    ambito === 'aziendale' &&
    Boolean(authUser) &&
    ['admin', 'operatore', 'esperto'].includes(authUser.ruolo);

  const refreshAlerts = useCallback(async () => {
    if (!canAccessCorporateAlerts) {
      setActiveAlerts([]);
      return;
    }
    try {
      const data = await apiGet(
        `/api/alerts?organization_id=${encodeURIComponent(DEFAULT_ORG_ID)}&active=true`
      );
      setActiveAlerts(data.alerts || []);
    } catch {
      // Mantiene stato corrente in caso di temporanea indisponibilità
    }
  }, [canAccessCorporateAlerts]);

  // Connessione SSE autenticata (?token=...) + fallback polling solo in Azienda per ruoli autorizzati
  useEffect(() => {
    if (!canAccessCorporateAlerts) {
      setActiveAlerts([]);
      setSseConnected(false);
      return;
    }

    refreshAlerts();

    // In modalità statica GitHub Pages non aprire EventSource SSE (non esiste un server Node remoto)
    if (IS_STATIC_DEMO) {
      setSseConnected(true);
      return;
    }

    let eventSource = null;
    try {
      const token = getStoredToken();
      const qs = new URLSearchParams({ organization_id: DEFAULT_ORG_ID });
      if (token) qs.set('token', token);
      eventSource = new EventSource(`/api/alerts/stream?${qs.toString()}`);

      eventSource.addEventListener('connected', () => setSseConnected(true));
      eventSource.addEventListener('alert', (event) => {
        try {
          const incoming = JSON.parse(event.data);
          setActiveAlerts((prev) => {
            const withoutDup = prev.filter((a) => a.id !== incoming.id);
            return [incoming, ...withoutDup];
          });
        } catch {
          refreshAlerts();
        }
      });
      eventSource.addEventListener('alert_resolved', () => refreshAlerts());
      eventSource.onerror = () => setSseConnected(false);
    } catch {
      setSseConnected(false);
    }

    const pollTimer = setInterval(refreshAlerts, 4000);

    return () => {
      clearInterval(pollTimer);
      if (eventSource) eventSource.close();
      setSseConnected(false);
    };
  }, [canAccessCorporateAlerts, refreshAlerts]);

  const selectCasaMode = useCallback(async () => {
    setAmbito('domestico');
    // Se non è Admin né Domestico, effettua login automatico demo come Utente Domestico
    if (!authUser || (authUser.ruolo !== 'domestico' && authUser.ruolo !== 'admin')) {
      try {
        await loginAsDemoRole('domestico');
      } catch {
        // ignore
      }
    }
  }, [authUser, loginAsDemoRole]);

  const selectAziendaMode = useCallback(
    async (targetRole = 'operatore') => {
      setAmbito('aziendale');
      if (
        !authUser ||
        (authUser.ruolo !== 'admin' &&
          authUser.ruolo !== targetRole &&
          (targetRole === 'esperto' || authUser.ruolo === 'domestico'))
      ) {
        try {
          await loginAsDemoRole(targetRole === 'esperto' ? 'esperto' : 'operatore');
        } catch {
          // ignore
        }
      }
    },
    [authUser, loginAsDemoRole]
  );

  const toggleAziendaRole = useCallback(async () => {
    const nextRole = authUser?.ruolo === 'esperto' ? 'operatore' : 'esperto';
    await loginAsDemoRole(nextRole);
  }, [authUser, loginAsDemoRole]);

  const syncModeFromDevice = useCallback((device) => {
    if (!device) return;
    if (device.ambito === 'aziendale') {
      setAmbito('aziendale');
    } else if (device.ambito === 'domestico') {
      setAmbito('domestico');
    }
  }, []);

  const acknowledgeAlert = useCallback(async (alertId) => {
    await apiPatch(`/api/alerts/${alertId}/ack`, {});
    setActiveAlerts((prev) => prev.filter((a) => a.id !== alertId));
  }, []);

  const triggerSimulatedAlert = useCallback(async (preset = PLC_ALERT_PRESETS[0]) => {
    setSimulatingAlert(true);
    try {
      const res = await apiPost('/api/alert', preset.payload);
      if (res?.alert) {
        setActiveAlerts((prev) => {
          const filtered = prev.filter((a) => a.id !== res.alert.id);
          return [res.alert, ...filtered];
        });
      }
      return res;
    } finally {
      setSimulatingAlert(false);
    }
  }, []);

  const value = {
    ambito,
    setAmbito,
    ruolo,
    authUser,
    authLoading,
    isAuthenticated,
    isAdmin,
    isEsperto,
    isOperatore,
    isDomestico,
    organizationId,
    organizationName,
    currentUser,
    activeAlerts,
    sseConnected,
    simulatingAlert,
    unreadMessagesCount,
    refreshUnreadCount,
    login,
    registerDomestic,
    loginAsDemoRole,
    logout,
    selectCasaMode,
    selectAziendaMode,
    toggleAziendaRole,
    syncModeFromDevice,
    refreshAlerts,
    acknowledgeAlert,
    triggerSimulatedAlert,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp deve essere usato dentro AppProvider');
  return ctx;
}
