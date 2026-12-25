<div align="center">
  <img src="assets/crabserver-tv.png" width="112" alt="CrabServer TV">
  <h1>CrabServer TV · Lampa Plugin</h1>
  <p>Два независимых компонента для домашнего медиасервера.</p>
  <p><a href="https://github.com/phariqueee/lampa-plugins/tree/crabserver-tv"><b>CrabServer TV</b></a> · <a href="https://github.com/phariqueee/lampa-plugins/tree/lampa-plugin"><b>Плагин Lampa</b></a> · <a href="https://github.com/phariqueee/lampa-plugins/issues">Обратная связь</a></p>
</div>

| 🦀 **CrabServer TV** | 🎬 **Lampa Plugin** |
| --- | --- |
| Приложение-медиасервер для Android TV, планшетов и смартфонов. Установщик для Windows. | Отдельное расширение Lampa: поиск серверов, карточки, автопереключение и диагностика. |
| **Версия приложения: 1.0.4** · ядро 0.4.4 | **Версия плагина: R32** |
| [Скачать APK](https://github.com/phariqueee/lampa-plugins/releases/latest) · [Windows](windows/README.md) | [Установка и возможности плагина](https://github.com/phariqueee/lampa-plugins/tree/lampa-plugin) |
| [Ветка crabserver-tv](https://github.com/phariqueee/lampa-plugins/tree/crabserver-tv) | [Ветка lampa-plugin](https://github.com/phariqueee/lampa-plugins/tree/lampa-plugin) |

## Быстрый старт

**На Android TV / планшете / телефоне (Android 7+):**

1. Установите [CrabServer TV](https://github.com/phariqueee/lampa-plugins/releases/latest) и [Lampa](https://github.com/lampa-app/LAMPA/releases/tag/v1.14.1).
2. В CrabServer TV откройте **Плагин → Скопировать и открыть Lampa**. В Lampa при первом подключении добавьте расширение по ссылке ниже, подтвердите и перезапустите Lampa.
3. В CrabServer TV укажите доверенный сайт Lampa и запустите сервер либо выберите сервер домашней сети. В Lampa проверьте выбранный адрес и **Встроенный клиент** в настройках TorrServer.

**На Windows или с компьютером в качестве сервера для ТВ:**

1. Установите [CrabServer Setup](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/windows/CrabServer-Setup.exe) и запустите из трея.
2. Установите [Lampa Desktop](https://github.com/Kolovatoff/lampa-desktop/releases/tag/v1.9.0) (если смотрите на ПК) и добавьте тот же плагин.
3. Для просмотра на ТВ подключите оба устройства к одной сети, [включите сетевой доступ на ПК](windows/README.md) и выберите сервер в Lampa на ТВ. Локальный сервер на телевизоре не нужен.

## Плагин Lampa

```text
https://phariqueee.github.io/lampa-plugins/c.js
```

[Резервная ссылка именно на R32](https://cdn.jsdelivr.net/gh/phariqueee/lampa-plugins@r32/c.js). Установка: **Настройки → Расширения → Добавить плагин**. Если постоянная ссылка уже установлена, перезапустите Lampa. Старый адрес меняйте у существующего расширения, не добавляйте вторую копию. С R32 можно включить **Автообновление ссылки плагина** (по умолчанию выключено).

[Быстрый гайд](QUICK-GUIDE.md). Новый экран предзагрузки использует фактические показатели CrabServer; включите **Настройки Lampa → TorrServer → Использовать буфер пред.загрузки**.

Для своих разрешённых источников: **Настройки Lampa → Парсер → Использовать парсер → Да**, подтвердите предупреждение. В настройках CrabServer добавьте адреса вручную или через QR, затем выберите парсер вручную либо автоматически.

[Полный гайд для приложения и Windows](https://github.com/phariqueee/lampa-plugins/tree/crabserver-tv) · [Возможности плагина и настройка Samsung/LG](https://github.com/phariqueee/lampa-plugins/tree/lampa-plugin)

## Авторы и исходники

**[phariqueee](https://github.com/phariqueee)** — разработчик проекта.

[Sheinices / CrabServer](https://github.com/Sheinices/CrabServer) — оригинальное ядро и логотип (GPL-3.0). [Lampa](https://github.com/yumata/lampa-source), [LAMPA Android](https://github.com/lampa-app/LAMPA) и [Lampa Desktop](https://github.com/Kolovatoff/lampa-desktop) — клиенты и API. [YouROK / TorrServer](https://github.com/YouROK/TorrServer), [Jackett](https://github.com/Jackett/Jackett), [TMDB](https://www.themoviedb.org/) — совместимые протоколы и метаданные.

Независимый проект, не официальный релиз CrabServer или Lampa. Контент не предоставляется; используйте свои файлы и разрешённые источники. Не открывайте порт сервера в интернет.

