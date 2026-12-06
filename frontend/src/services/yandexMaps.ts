import type * as YMaps from '@yandex/ymaps3-types';

declare global {
  interface Window {
    ymaps3: typeof YMaps;
  }
}
const SCRIPT_URL = 'https://api-maps.yandex.ru/v3/';

let apiPromise: Promise<typeof YMaps> | undefined;

/** window.ymaps3 появляется не сразу после события onload; ждём его появления. */
function waitForApi(timeoutMs: number): Promise<typeof YMaps> {
  const start = performance.now();
  return new Promise((resolve, reject) => {
    const step = () => {
      const api = window.ymaps3 as typeof YMaps | undefined;
      if (api) return resolve(api);
      if (performance.now() - start > timeoutMs)
        return reject(new Error('API не инициализировался после загрузки скрипта'));
      window.setTimeout(step, 20);
    };
    step();
  });
}

/**
 * Доступен ли хост карт в принципе. Режим no-cors возвращает opaque-ответ без
 * CORS-заголовков, но на резолвится успешно, если сеть и сервер живы: так можно
 * отличить сбой сети от 403-отказа ключа/реферера.
 */
function isHostReachable(url: string): Promise<boolean> {
  return fetch(url, { method: 'HEAD', mode: 'no-cors', cache: 'no-store' })
    .then(() => true)
    .catch(() => false);
}

export function loadMapApi(key: string): Promise<typeof YMaps> {
  if (!apiPromise)
    apiPromise = new Promise<typeof YMaps>((resolve, reject) => {
      const script = document.createElement('script');
      let timer: number | undefined;

      const fail = (message: string) => {
        if (timer !== undefined) window.clearTimeout(timer);
        script.remove();
        reject(new Error(message));
      };

      timer = window.setTimeout(
        () => fail('Карта не ответила за 15 секунд. Проверьте сеть и ключ.'),
        15000,
      );

      script.src = `${SCRIPT_URL}?apikey=${encodeURIComponent(key)}&lang=ru_RU`;
      script.onload = () => {
        void (async () => {
          try {
            const api = await waitForApi(8000);
            await api.ready;
            if (timer !== undefined) window.clearTimeout(timer);
            resolve(api);
          } catch {
            fail('API карты не инициализировался. Проверьте ключ и разрешённые адреса.');
          }
        })();
      };
      script.onerror = () => {
        // Хост жив, но ответил отказом (например, HTTP 403 «Invalid api key» из-за
        // HTTP Referer), либо сети нет вообще. Различаем по доступности хоста.
        void isHostReachable(script.src).then((reachable) =>
          fail(
            reachable
              ? 'Яндекс отклонил запрос к ключу. В настройках ключа разрешите HTTP Referer для http://127.0.0.1:* и http://localhost:* (и https-варианты), затем перезапустите Vite.'
              : 'Не удалось загрузить Яндекс Карты. Проверьте подключение к интернету.',
          ),
        );
      };
      document.head.appendChild(script);
    }).catch((error) => {
      apiPromise = undefined;
      throw error;
    });
  return apiPromise;
}
