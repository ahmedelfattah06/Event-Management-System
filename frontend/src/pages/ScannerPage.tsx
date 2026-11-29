import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock3,
  Keyboard,
  QrCode,
  ScanLine,
  Video,
  VideoOff,
  XCircle,
} from 'lucide-react';
import { checkinApi, describeError, eventsApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { roleHome } from './auth/LoginPage';
import { useFormatters } from '../lib/format';
import { AdmitMarks } from '../components/ui/AdmitMarks';
import type { CheckinResult, StaffEvent } from '../lib/types';

interface SessionScan {
  id: string;
  result: CheckinResult;
  at: string;
}

const resultTheme: Record<
  CheckinResult['code'],
  { bg: string; fg: string; key: string; icon: typeof CheckCircle2 }
> = {
  GRANTED: { bg: '#12A66A', fg: '#FFFFFF', key: 'scanner.granted', icon: CheckCircle2 },
  ALREADY_USED: { bg: '#E58A00', fg: '#15173B', key: 'scanner.alreadyUsed', icon: Clock3 },
  INVALID: { bg: '#D93A3F', fg: '#FFFFFF', key: 'scanner.invalid', icon: XCircle },
  WRONG_EVENT: { bg: '#D93A3F', fg: '#FFFFFF', key: 'scanner.wrongEvent', icon: AlertTriangle },
  CANCELLED: { bg: '#D93A3F', fg: '#FFFFFF', key: 'scanner.cancelled', icon: XCircle },
  EVENT_NOT_ACTIVE: { bg: '#5B5E85', fg: '#FFFFFF', key: 'scanner.eventNotActive', icon: Ban },
};

const SCANNER_ELEMENT = 'ems-scanner-region';

const RESULT_VISIBLE_MS = 2500;
const DUPLICATE_SCAN_MS = 3000;
const MAX_SESSION_SCANS = 10;

/** Short WebAudio beep: high and single for a grant, low and double for a rejection. */
function playGateTone(code: CheckinResult['code']) {
  try {
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    const good = code === 'GRANTED';
    const tones = good ? [880] : [320, 240];
    tones.forEach((frequency, index) => {
      const start = ctx.currentTime + index * 0.16;
      const duration = good ? 0.18 : 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    });
    window.setTimeout(() => void ctx.close(), good ? 350 : 520);
  } catch {
    /* Audio is a progressive enhancement: some browsers block it until a gesture. */
  }
}

function vibrate(code: CheckinResult['code']) {
  try {
    navigator.vibrate?.(code === 'GRANTED' ? [40] : [80, 60, 80]);
  } catch {
    /* Vibration is optional. */
  }
}

export function ScannerPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { dateTime, time, number } = useFormatters();

  const [eventId, setEventId] = useState('');
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualValue, setManualValue] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualBusy, setManualBusy] = useState(false);
  const [scans, setScans] = useState<SessionScan[]>([]);
  const [result, setResult] = useState<CheckinResult | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const startingRef = useRef(false);
  const busyRef = useRef(false);
  const eventIdRef = useRef('');
  const resultTimer = useRef<number | null>(null);
  const lastScanRef = useRef<{ value: string; at: number }>({ value: '', at: 0 });
  const handleDecodedRef = useRef<(text: string) => void>(() => {});

  const eventsQuery = useQuery({
    queryKey: ['scanner-events', user?.role],
    queryFn: async (): Promise<StaffEvent[]> => {
      if (user?.role === 'STAFF') return checkinApi.staffEvents();
      const list = await eventsApi.mine();
      return list.map((event) => ({
        id: event.id,
        title: event.title,
        location: event.location,
        startAt: event.startAt,
        endAt: event.endAt,
        status: event.status,
        imageUrl: event.imageUrl,
        sold: event.stats?.sold ?? 0,
        checkedIn: event.stats?.checkedIn ?? 0,
      }));
    },
    enabled: Boolean(user),
  });

  const events = useMemo(
    () => (eventsQuery.data ?? []).filter((event) => event.status === 'PUBLISHED'),
    [eventsQuery.data],
  );
  const selected = events.find((event) => event.id === eventId);

  useEffect(() => {
    if (!eventId && events.length > 0) setEventId(events[0].id);
  }, [events, eventId]);

  useEffect(() => {
    eventIdRef.current = eventId;
  }, [eventId]);

  const stopCamera = useCallback(async () => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    setCameraOn(false);
    setCameraBusy(false);
    if (!scanner) return;
    try {
      await scanner.stop();
      scanner.clear();
    } catch {
      /* camera already stopped */
    }
  }, []);

  const startCamera = useCallback(async () => {
    if (startingRef.current || scannerRef.current) return;
    startingRef.current = true;
    setCameraBusy(true);
    setCameraError(null);
    setCameraOn(true);
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const scanner = new Html5Qrcode(SCANNER_ELEMENT, { verbose: false });
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 }, aspectRatio: 1 },
        (text) => handleDecodedRef.current(text),
        () => {
          /* per-frame decode misses are normal */
        },
      );
    } catch {
      setCameraError(t('scanner.cameraError'));
      setCameraOn(false);
      const scanner = scannerRef.current;
      scannerRef.current = null;
      if (scanner) {
        try {
          scanner.clear();
        } catch {
          /* ignore */
        }
      }
    } finally {
      startingRef.current = false;
      setCameraBusy(false);
    }
  }, [t]);

  const pauseCamera = useCallback(async () => {
    const scanner = scannerRef.current;
    if (!scanner) return;
    try {
      scanner.pause(true);
    } catch {
      /* ignore */
    }
  }, []);

  const resumeCamera = useCallback(async () => {
    const scanner = scannerRef.current;
    if (!scanner) return;
    try {
      scanner.resume();
    } catch {
      /* ignore */
    }
  }, []);

  const dismissResult = useCallback(() => {
    if (resultTimer.current) {
      window.clearTimeout(resultTimer.current);
      resultTimer.current = null;
    }
    setResult(null);
    busyRef.current = false;
    void resumeCamera();
  }, [resumeCamera]);

  const runCheckin = useCallback(
    async (value: string, method: 'QR' | 'MANUAL') => {
      if (busyRef.current || !eventIdRef.current) return;
      const now = Date.now();
      if (
        method === 'QR' &&
        lastScanRef.current.value === value &&
        now - lastScanRef.current.at < DUPLICATE_SCAN_MS
      ) {
        return;
      }
      lastScanRef.current = { value, at: now };
      busyRef.current = true;
      await pauseCamera();
      try {
        const payload =
          method === 'QR'
            ? checkinApi.scan(value, eventIdRef.current)
            : value.includes('@')
              ? checkinApi.manual({ email: value, eventId: eventIdRef.current })
              : checkinApi.manual({ ticketCode: value, eventId: eventIdRef.current });
        const outcome = await payload;
        setResult(outcome);
        playGateTone(outcome.code);
        vibrate(outcome.code);
        setScans((previous) =>
          [
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              result: outcome,
              at: new Date().toISOString(),
            },
            ...previous,
          ].slice(0, MAX_SESSION_SCANS),
        );
        if (outcome.code === 'GRANTED') {
          setManualValue('');
          void eventsQuery.refetch();
        }
        if (resultTimer.current) window.clearTimeout(resultTimer.current);
        resultTimer.current = window.setTimeout(() => {
          setResult(null);
          busyRef.current = false;
          void resumeCamera();
        }, RESULT_VISIBLE_MS);
      } catch (err) {
        toast.error(describeError(err, t));
        busyRef.current = false;
        await resumeCamera();
      }
    },
    [eventsQuery, pauseCamera, resumeCamera, t],
  );

  useEffect(() => {
    handleDecodedRef.current = (text: string) => {
      const token = text.trim();
      if (!token) return;
      void runCheckin(token, 'QR');
    };
  }, [runCheckin]);

  useEffect(() => {
    return () => {
      if (resultTimer.current) window.clearTimeout(resultTimer.current);
      const scanner = scannerRef.current;
      scannerRef.current = null;
      if (scanner) {
        scanner
          .stop()
          .then(() => scanner.clear())
          .catch(() => {
            /* ignore */
          });
      }
    };
  }, []);

  const submitManual = (event: FormEvent) => {
    event.preventDefault();
    const value = manualValue.trim();
    if (!value) {
      setManualError(t('common.required'));
      return;
    }
    setManualError(null);
    setManualBusy(true);
    void runCheckin(value, 'MANUAL').finally(() => setManualBusy(false));
  };

  const changeEvent = (next: string) => {
    setEventId(next);
    setScans([]);
    setResult(null);
    busyRef.current = false;
    setManualValue('');
    setManualError(null);
  };

  const theme = result ? resultTheme[result.code] : null;
  const ResultIcon = theme?.icon;

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-[#0A0B22] text-[#F2F2FA]">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0A0B22]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <Link
            to={user ? roleHome(user.role) : '/'}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-control px-2 text-sm font-medium text-white/70 hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
            {t('common.back')}
          </Link>
          <p className="flex items-center gap-2 text-sm font-bold">
            <ScanLine className="h-4 w-4 text-[#FFB81F]" aria-hidden />
            {t('scanner.title')}
          </p>

          <div className="ms-auto flex w-full items-center gap-2 sm:w-auto">
            <label htmlFor="scanner-event" className="sr-only">
              {t('scanner.chooseEvent')}
            </label>
            <select
              id="scanner-event"
              value={eventId}
              onChange={(e) => changeEvent(e.target.value)}
              className="min-h-[40px] w-full min-w-0 rounded-control border border-white/15 bg-[#15173B] px-3 text-sm text-white sm:w-64"
            >
              {events.length === 0 && <option value="">{t('scanner.chooseEvent')}</option>}
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title}
                </option>
              ))}
            </select>
            {cameraOn ? (
              <button
                type="button"
                onClick={() => void stopCamera()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-control border border-white/15 px-3 text-sm font-semibold text-white/80 hover:bg-white/10"
              >
                <VideoOff className="h-4 w-4" aria-hidden />
                {t('scanner.stopCamera')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startCamera()}
                disabled={!eventId || cameraBusy}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-control bg-[#3B3BF5] px-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                <Video className="h-4 w-4" aria-hidden />
                {t('scanner.startCamera')}
              </button>
            )}
          </div>
        </div>
      </header>

      {eventsQuery.isLoading ? (
        <div className="flex min-h-[60vh] items-center justify-center">
          <p className="text-sm text-white/60">{t('common.loading')}</p>
        </div>
      ) : events.length === 0 ? (
        <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-6 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10">
            <QrCode className="h-6 w-6 text-[#FFB81F]" aria-hidden />
          </span>
          <h1 className="mt-4 text-2xl font-extrabold text-white">{t('scanner.noEvents')}</h1>
          <p className="mt-2 text-sm text-white/60">{t('scanner.noEventsHint')}</p>
          <Link
            to={user ? roleHome(user.role) : '/'}
            className="mt-6 inline-flex min-h-[44px] items-center rounded-control bg-white/10 px-4 text-sm font-semibold text-white hover:bg-white/15"
          >
            {t('common.back')}
          </Link>
        </div>
      ) : (
        <main className="mx-auto grid max-w-6xl gap-5 px-4 py-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <section className="min-w-0">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[18px] border border-white/12 bg-[#101232] sm:aspect-[16/11]">
              <div
                id={SCANNER_ELEMENT}
                className={`absolute inset-0 [&_video]:h-full [&_video]:w-full [&_video]:object-cover ${
                  cameraOn ? '' : 'hidden'
                }`}
              />

              {!cameraOn && (
                <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/8 ring-1 ring-white/15">
                    <QrCode className="h-7 w-7 text-[#FFB81F]" aria-hidden />
                  </span>
                  <p className="mt-4 text-sm font-medium text-white/80">
                    {cameraError ? t('scanner.cameraError') : t('scanner.cameraHint')}
                  </p>
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    disabled={cameraBusy}
                    className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-control bg-[#3B3BF5] px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
                  >
                    <Video className="h-4 w-4" aria-hidden />
                    {cameraBusy ? t('scanner.cameraStarting') : t('scanner.startCamera')}
                  </button>
                </div>
              )}

              <div className="pointer-events-none absolute inset-0" aria-hidden>
                <span className="absolute start-[8%] top-[8%] h-10 w-10 rounded-ss-[10px] border-s-2 border-t-2 border-[#FFB81F]/80" />
                <span className="absolute end-[8%] top-[8%] h-10 w-10 rounded-se-[10px] border-e-2 border-t-2 border-[#FFB81F]/80" />
                <span className="absolute bottom-[8%] start-[8%] h-10 w-10 rounded-es-[10px] border-b-2 border-s-2 border-[#FFB81F]/80" />
                <span className="absolute bottom-[8%] end-[8%] h-10 w-10 rounded-ee-[10px] border-b-2 border-e-2 border-[#FFB81F]/80" />
                {cameraOn && (
                  <span className="scan-line absolute inset-x-[12%] h-px bg-gradient-to-r from-transparent via-[#FFB81F] to-transparent" />
                )}
              </div>

              {cameraOn && (
                <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-[11px] font-medium uppercase tracking-[0.2em] text-white/50">
                  {t('scanner.cameraHint')}
                </p>
              )}
            </div>

            {selected && (
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-ticket border border-white/10 bg-white/[0.04] px-4 py-3 text-xs text-white/60">
                <span className="font-semibold text-white/85">{selected.title}</span>
                <span>{dateTime(selected.startAt)}</span>
                <span className="line-clamp-1">{selected.location}</span>
              </div>
            )}
          </section>

          <aside className="space-y-4">
            <section className="rounded-ticket border border-white/10 bg-white/[0.04] p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">{t('scanner.gateProgress')}</h2>
                <span className="text-[11px] uppercase tracking-wide text-white/50">
                  {selected ? number(selected.checkedIn) : 0}/{selected ? number(selected.sold) : 0}
                </span>
              </div>
              <p className="nums mt-2 text-3xl font-extrabold text-white">
                {selected ? number(selected.checkedIn) : 0}
                <span className="text-base font-semibold text-white/50">
                  {' '}
                  / {selected ? number(selected.sold) : 0}
                </span>
              </p>
              <AdmitMarks
                className="mt-2 h-3"
                checked={selected?.checkedIn ?? 0}
                total={selected?.sold ?? 0}
                segments={32}
                label={t('scanner.checkedInOf', {
                  checked: number(selected?.checkedIn ?? 0),
                  sold: number(selected?.sold ?? 0),
                })}
                filledClassName="bg-[#12A66A]"
                emptyClassName="bg-white/15"
              />
              <p className="mt-2 text-xs text-white/55">
                {t('scanner.checkedInOf', {
                  checked: number(selected?.checkedIn ?? 0),
                  sold: number(selected?.sold ?? 0),
                })}
              </p>
            </section>

            <section className="rounded-ticket border border-white/10 bg-white/[0.04] p-4">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <Keyboard className="h-4 w-4 text-[#FFB81F]" aria-hidden />
                {t('scanner.manualEntry')}
              </h2>
              <p className="mt-1 text-xs text-white/55">{t('scanner.manualHint')}</p>
              <form onSubmit={submitManual} noValidate className="mt-3 space-y-2">
                <label htmlFor="manual-entry" className="sr-only">
                  {t('scanner.ticketCodeOrEmail')}
                </label>
                <input
                  id="manual-entry"
                  value={manualValue}
                  onChange={(e) => {
                    setManualValue(e.target.value);
                    setManualError(null);
                  }}
                  placeholder={t('scanner.ticketCodeOrEmail')}
                  autoComplete="off"
                  autoCapitalize="none"
                  className="min-h-[44px] w-full rounded-control border border-white/15 bg-[#15173B] px-3 text-sm text-white placeholder:text-white/35"
                  aria-invalid={Boolean(manualError)}
                />
                {manualError && <p className="text-xs text-[#FF9DA0]">{manualError}</p>}
                <button
                  type="submit"
                  disabled={manualBusy || !eventId}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-control bg-[#FFB81F] px-4 text-sm font-bold text-[#15173B] hover:opacity-90 disabled:opacity-50"
                >
                  <ScanLine className="h-4 w-4" aria-hidden />
                  {t('scanner.checkIn')}
                </button>
              </form>
            </section>

            <section className="rounded-ticket border border-white/10 bg-white/[0.04] p-4">
              <h2 className="text-sm font-bold text-white">{t('scanner.lastScans')}</h2>
              {scans.length === 0 ? (
                <p className="mt-2 text-xs text-white/50">{t('scanner.noScans')}</p>
              ) : (
                <ul className="mt-2 divide-y divide-white/10">
                  {scans.map((scan) => {
                    const scanTheme = resultTheme[scan.result.code];
                    return (
                      <li key={scan.id} className="flex items-center justify-between gap-3 py-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-white">
                            {scan.result.holderName ?? t(scanTheme.key)}
                          </p>
                          <p className="nums truncate text-[10px] text-white/45">
                            {scan.result.ticketCode ?? '—'}
                          </p>
                        </div>
                        <div className="shrink-0 text-end">
                          <span
                            className="inline-flex rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide"
                            style={{ background: scanTheme.bg, color: scanTheme.fg }}
                          >
                            {t(scanTheme.key)}
                          </span>
                          <p className="nums mt-1 text-[10px] text-white/45">{time(scan.at)}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </aside>
        </main>
      )}

      {result && theme && ResultIcon && (
        <div
          className="gate-flood fixed inset-0 z-50 flex flex-col items-center justify-center px-6 text-center"
          style={{ background: theme.bg, color: theme.fg }}
          role="alertdialog"
          aria-modal="true"
          aria-label={t(theme.key)}
          onClick={dismissResult}
        >
          <ResultIcon className="h-24 w-24" aria-hidden strokeWidth={1.6} />
          <p className="mt-5 text-xs font-bold uppercase tracking-[0.34em] opacity-80">
            {t(theme.key)}
          </p>
          {result.holderName ? (
            <p className="mt-2 max-w-2xl text-3xl font-extrabold leading-tight sm:text-5xl">
              {result.holderName}
            </p>
          ) : (
            <p className="mt-2 max-w-2xl text-2xl font-extrabold leading-tight sm:text-4xl">
              {result.message}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm font-medium opacity-90">
            {result.ticketType && <span>{result.ticketType}</span>}
            {result.ticketCode && <span className="nums">{result.ticketCode}</span>}
            {result.code === 'ALREADY_USED' && result.checkedInAt && (
              <span>{t('scanner.earlier', { time: time(result.checkedInAt) })}</span>
            )}
          </div>

          {result.code !== 'GRANTED' && (
            <p className="mt-3 max-w-md text-sm opacity-85">{result.message}</p>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              dismissResult();
            }}
            className="mt-9 inline-flex min-h-[48px] items-center gap-2 rounded-control bg-black/20 px-6 text-sm font-bold uppercase tracking-wider hover:bg-black/30"
          >
            <ScanLine className="h-4 w-4" aria-hidden />
            {t('scanner.scanAgain')}
          </button>
          <p className="mt-3 text-[11px] uppercase tracking-[0.2em] opacity-60">
            {t('scanner.dismiss')}
          </p>
        </div>
      )}
    </div>
  );
}
