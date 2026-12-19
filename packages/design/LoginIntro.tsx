import { useEffect, useRef } from 'react';

/** Only mounted for a newly authenticated session. A playback failure must never block entry. */
export function LoginIntro({ onFinish }: { onFinish: () => void }) {
  const player = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const video = player.current;
    if (!video || motion.matches) {
      onFinish();
      return;
    }
    const finishOnPreferenceChange = () => {
      if (motion.matches) onFinish();
    };
    const format = window.matchMedia('(orientation: portrait)').matches ? 'portrait' : 'wide';
    video.src = import.meta.env.BASE_URL + 'brand/login-' + format + '.mp4';
    let mounted = true;
    void video.play().catch(() => {
      if (mounted) onFinish();
    });
    const timeout = window.setTimeout(onFinish, 8500);
    motion.addEventListener('change', finishOnPreferenceChange);
    return () => {
      mounted = false;
      video.pause();
      window.clearTimeout(timeout);
      motion.removeEventListener('change', finishOnPreferenceChange);
    };
  }, [onFinish]);

  return (
    <main
      className="login-film"
      aria-label="Dhandho"
      onKeyDown={event => {
        if (event.key === 'Escape') onFinish();
      }}
    >
      <video ref={player} playsInline muted aria-hidden="true" onEnded={onFinish} onError={onFinish} />
      <button type="button" autoFocus onClick={onFinish}>
        Skip intro
      </button>
    </main>
  );
}
