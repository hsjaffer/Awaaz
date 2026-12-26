'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Mic, Square } from 'lucide-react';
import { apiFetch, getStoredUser, saveSession } from '@/lib/api';
import { LANG_LIST, getLangPack, type LangCode } from '@/lib/languages';
import { describeMicError, getAudioExtension, getBestAudioMimeType } from '@/lib/mic';

// Exact Task 3 #1: Onboarding asks ONLY for the language (in each language's own script)
// and the business name (spoken via real MediaRecorder audio -> Whisper STT).
export default function OnboardingPage() {
  const router = useRouter();
  const [language, setLanguage] = useState<LangCode>('ur');
  const [businessName, setBusinessName] = useState('');
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const pack = getLangPack(language);

  async function toggleSpeakName() {
    setError('');
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setError(pack.micInsecure);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError(pack.micNotFound);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getBestAudioMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 300) {
          setError(pack.noAudio);
          return;
        }
        setProcessing(true);
        try {
          const fd = new FormData();
          const ext = getAudioExtension(blob.type);
          fd.append('audio', blob, `shopname.${ext}`);
          fd.append('language', language);
          const res = await apiFetch('/api/v1/auth/transcribe', { method: 'POST', body: fd });
          if (res.data?.text) setBusinessName(res.data.text);
          else setError(pack.noAudio);
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setProcessing(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
          setRecording(false);
        }
      }, 10000);
    } catch (err) {
      setError(describeMicError(err, pack));
    }
  }

  async function saveOnboarding() {
    setError('');
    if (!businessName.trim()) {
      setError(pack.spokenNameHint);
      return;
    }
    try {
      const res = await apiFetch('/api/v1/auth/onboarding', {
        method: 'POST',
        body: JSON.stringify({
          language,
          businessName: businessName.trim(),
        }),
      });
      saveSession(res.data.accessToken, res.data.user || getStoredUser(), res.data.business);
      router.push('/owner');
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <main className="hero-emerald-panel flex min-h-screen flex-col items-center justify-center px-4 py-8" dir={pack.dir}>
      <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-white p-7 shadow-2xl shadow-emerald-950/40">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e7f8ef] text-[#008069]">
          <Mic className="h-6 w-6" />
        </div>
        <h1 className="mb-5 text-center text-2xl font-extrabold text-[#073b2d]">{pack.chooseLanguage}</h1>

        {/* All 6 required Pakistani languages, shown in EACH language's OWN script */}
        <div className="mb-6 grid grid-cols-2 gap-3">
          {LANG_LIST.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLanguage(l.code)}
              className={`flex items-center justify-between rounded-2xl border-2 px-4 py-4 text-xl font-bold transition ${
                language === l.code
                  ? 'border-[#00a884] bg-[#e7f8ef] text-[#0a3d2b] shadow-sm'
                  : 'border-[#dde5e0] bg-[#f7faf8] text-[#54656f] hover:border-[#ccebdd] hover:bg-[#eff8f3]'
              }`}
            >
              <span>{l.nativeName}</span>
              {language === l.code && <CheckCircle2 className="h-5 w-5 text-[#00a884]" />}
            </button>
          ))}
        </div>

        {/* Spoken Business Name (No typing required!) */}
        <div className="mb-5 flex flex-col items-center rounded-2xl bg-[#f2fbf6] p-6 text-center ring-1 ring-[#ccebdd]">
          <p className="mb-4 text-lg font-bold text-[#073b2d]">{pack.businessNamePrompt}</p>
          <button
            type="button"
            onClick={() => void toggleSpeakName()}
            aria-label={pack.businessNamePrompt}
            className={`flex h-24 w-24 items-center justify-center rounded-full text-white shadow-xl transition active:scale-95 ${
              recording
                ? 'mic-orb-recording bg-gradient-to-br from-[#ef4444] to-[#dc2626]'
                : 'mic-orb-idle bg-gradient-to-br from-[#008069] via-[#00a884] to-[#25d366] hover:scale-105'
            }`}
          >
            {recording ? <Square className="h-9 w-9 fill-white" /> : <Mic className="h-11 w-11" />}
          </button>
          <p className="mt-4 text-sm font-semibold text-[#54656f]">
            {recording ? pack.listening : processing ? pack.understanding : businessName || pack.spokenNameHint}
          </p>
        </div>

        {error && (
          <div role="alert" className="mb-4 space-y-2 rounded-xl bg-rose-50 p-3 text-center text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => setBusinessName(pack.nativeName === 'اردو' ? 'ریاض ٹریڈرز' : 'Riaz Shop')}
              className="rounded-lg bg-rose-100 px-3 py-1 text-[11px] font-bold text-rose-900 hover:bg-rose-200"
            >
              Use Demo Name (No Mic)
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => void saveOnboarding()}
          disabled={!businessName.trim() || processing}
          className="btn-wa-green w-full rounded-2xl py-4 text-xl font-extrabold text-white shadow-lg shadow-emerald-600/25 transition disabled:opacity-40"
        >
          {pack.saveAndStart}
        </button>
      </div>
    </main>
  );
}
