<div align="center">
  <img src="assets/crabserver-tv.png" width="112" alt="CrabServer TV">
  <h1>CrabServer TV · Lampa Plugin</h1>
  <p>Два независимых компонента домашнего медиасервера.</p>
  <p><a href="https://github.com/phariqueee/lampa-plugins/tree/crabserver-tv"><b>CrabServer TV</b></a> · <a href="https://github.com/phariqueee/lampa-plugins/tree/lampa-plugin"><b>Плагин Lampa</b></a> · <a href="https://github.com/phariqueee/lampa-plugins/issues">Обратная связь</a></p>
</div>

| 🦀 **CrabServer TV** | 🎬 **Lampa Plugin** |
| --- | --- |
| Медиасервер для Android TV, планшетов, смартфонов и установщик для Windows. | Отдельное расширение Lampa: серверы, личные парсеры, карточки и диагностика. |
| **Версия приложения: 1.0.5** · ядро 0.4.5 | **Версия плагина: R36** |
| [Скачать APK](https://github.com/phariqueee/lampa-plugins/releases/tag/tv-v1.0.5) · [Windows](windows/README.md) | [Установка и возможности плагина](https://github.com/phariqueee/lampa-plugins/tree/lampa-plugin) |
| [Ветка crabserver-tv](https://github.com/phariqueee/lampa-plugins/tree/crabserver-tv) | [Ветка lampa-plugin](https://github.com/phariqueee/lampa-plugins/tree/lampa-plugin) |

## Быстрый старт

**На Android TV / планшете / телефоне (Android 7+):**

1. Установите [CrabServer TV](https://github.com/phariqueee/lampa-plugins/releases/tag/tv-v1.0.5) и [Lampa](https://github.com/lampa-app/LAMPA/releases/tag/v1.14.1).
2. В CrabServer TV откройте **Плагин → Скопировать и открыть Lampa**. При первом подключении в Lampa добавьте расширение по ссылке ниже, подтвердите и перезапустите Lampa.
3. В CrabServer TV укажите доверенный сайт Lampa и запустите сервер либо выберите сервер домашней сети. В Lampa проверьте состояние и адрес в настройках CrabServer. Если сервер ещё не найден, нажмите **Повторить поиск**. При необходимости выберите сервер вручную.

**На Windows или с компьютером в качестве сервера для ТВ:**

1. Установите [CrabServer Setup 0.4.5.1](https://github.com/phariqueee/lampa-plugins/releases/download/tv-v1.0.5/CrabServer-Windows-Setup-0.4.5.1.exe) и запустите сервер.
2. Установите [Lampa Desktop](https://github.com/Kolovatoff/lampa-desktop/releases/tag/v1.9.0) (если смотрите на ПК), добавьте плагин и выйдите из настроек. Если предложен выбор из двух локальных медиасерверов, выберите **CrabServer (рекомендуем)** или оставьте TorrServer. Существующий выбор без подтверждения не заменяется.
3. Для просмотра на ТВ подключите оба устройства к одной сети, [включите сетевой доступ на ПК](windows/README.md) и выберите сервер в Lampa на ТВ. Локальный сервер на телевизоре не нужен.

## Плагин Lampa

```text
https://phariqueee.github.io/lampa-plugins/c.js
```

[Резервная ссылка именно на R36](https://cdn.jsdelivr.net/gh/phariqueee/lampa-plugins@r36/c.js). Установка: **Настройки → Расширения → Добавить плагин**. Если постоянная ссылка уже установлена, перезапустите Lampa. Старый адрес меняйте у существующего расширения, не добавляйте вторую копию. **Автообновление ссылки плагина** проверяет подтверждённый новый выпуск; настройку можно отключить.

[Быстрый гайд](QUICK-GUIDE.md) · [Что нового в R36](CHANGELOG-R36.md). R36 повторно проверяет выбранный сервер после пробуждения/восстановления сети, уточняет подтверждённые ошибки подключения и улучшает сосуществование плашек с другими расширениями. Другие плагины и настройки не изменяет. Для экрана предзагрузки включите **Настройки Lampa → TorrServer → Использовать буфер пред.загрузки**, если этот пункт есть.

Для своих разрешённых источников: **Настройки Lampa → Парсер → Использовать парсер → Да**, подтвердите предупреждение. В настройках CrabServer добавьте адреса вручную либо через **Настроить парсеры с ПК или телефона**. QR, одноразовый код и локальный адрес показаны вместе. Затем выберите парсер вручную или используйте необязательный автовыбор.

[Полный гайд для приложения и Windows](https://github.com/phariqueee/lampa-plugins/tree/crabserver-tv) · [Настройка плагина и Samsung/LG](https://github.com/phariqueee/lampa-plugins/tree/lampa-plugin)

## Авторы и исходники

**[phariqueee](https://github.com/phariqueee)** — разработчик проекта.

[Sheinices / CrabServer](https://github.com/Sheinices/CrabServer) — оригинальное ядро и логотип (GPL-3.0). [Lampa](https://github.com/yumata/lampa-source), [LAMPA Android](https://github.com/lampa-app/LAMPA) и [Lampa Desktop](https://github.com/Kolovatoff/lampa-desktop) — клиенты и API. [YouROK / TorrServer](https://github.com/YouROK/TorrServer), [TMDB](https://www.themoviedb.org/) — совместимые протоколы и метаданные.

Независимый проект, не официальный релиз CrabServer или Lampa. Контент не предоставляется; используйте свои файлы и разрешённые источники. Не открывайте порт сервера в интернет.
