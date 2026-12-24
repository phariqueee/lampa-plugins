<div align="center">
  <h1>CrabServer Plugin для Lampa</h1>
  <p>Отдельное расширение Lampa для доступа к CrabServer и TorrServer в домашней сети.</p>
  <p><b>Стабильная версия R29</b> · <a href="https://github.com/phariqueee/lampa-plugins/tree/crabserver-tv">CrabServer TV (приложение)</a></p>
</div>

## Установка

```text
https://phariqueee.github.io/lampa-plugins/c.js
```

[Резервная ссылка CDN](https://cdn.jsdelivr.net/gh/phariqueee/lampa-plugins@cs/c.js)

1. Откройте Lampa → **Настройки → Расширения → Добавить плагин**.
2. Вставьте ссылку, подтвердите и перезапустите Lampa.
3. В настройках плагина нажмите **Найти сервер сейчас → Выбрать сервер**. Для локального CrabServer нужен запущенный сервер. В настройках TorrServer используйте встроенный клиент.

При обновлении меняйте ссылку существующего расширения, не добавляйте вторую копию. Ссылки на APK находятся в [ветке CrabServer TV](https://github.com/phariqueee/lampa-plugins/tree/crabserver-tv).

## Возможности

- Поиск и выбор локальных серверов домашней сети.
- **Автопереключение сервера (Android):** по умолчанию выключено. При включении плагин выбирает встроенный плеер Lampa для торрентов; при выключении возвращает прежний. После 20 секунд подтверждённой недоступности он продолжает тот же полностью доступный файл с сохранённой позиции на резервном сервере. С внешними плеерами не работает.
- **Отображать качество на карточках → Да**: качество по метаданным лично настроенных источников, не по TMDB. CAMRip/TS выделены красным, функция по умолчанию выключена.
- **Фильм / Сериал:** сезоны, серии, прогресс и статус завершения по данным каталога Lampa.
- **Ввести с ПК или телефона (Android):** QR-код на 5 минут, четыре поля, подтверждение сохранения в Lampa; пустые поля не меняют старые значения.

## Samsung / LG с Lampa через MSX

Запустите CrabServer на компьютере или другом Android-устройстве в домашней сети. Автопоиск зависит от сетевых API устройства. Если он недоступен, используйте ту же кнопку **Найти сервер сейчас** и введите IP один раз. Физические Samsung/LG пока не проверены.

## Что нового в R29

- Резервный ручной IP только при недоступном или неуспешном автопоиске на телевизорах без Android-моста.
- Включаемая отметка качества на карточках; распознавание CAMRip/TS и скрытие повторяющихся плашек.
- Аккуратные подписи «Фильм» / «Сериал», сезоны, серии, статус.

[Исходный JS](crabserver-settings.js) · [Версия R29](https://github.com/phariqueee/lampa-plugins/tree/r29) · [Главная проекта](https://github.com/phariqueee/lampa-plugins).

## Авторы и источники

**[phariqueee](https://github.com/phariqueee)** — разработчик.
[Lampa](https://github.com/yumata/lampa-source), [LAMPA Android](https://github.com/lampa-app/LAMPA), [Lampa Desktop](https://github.com/Kolovatoff/lampa-desktop), [Sheinices / CrabServer](https://github.com/Sheinices/CrabServer), [YouROK / TorrServer](https://github.com/YouROK/TorrServer), [Jackett](https://github.com/Jackett/Jackett), [TMDB](https://www.themoviedb.org/) — API, совместимый протокол и метаданные.

Плагин не предоставляет контент. Используйте разрешённые источники; не отключайте WAF и не открывайте сервер в интернет.

