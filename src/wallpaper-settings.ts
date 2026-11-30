import './wallpaper-settings.css';
import { escape, icon } from './dom';
import { infoMark } from './tooltip';
import { wallpaperAt, wallpaperPeriods, wallpaperSets, type WallpaperController, type WallpaperPreferences } from './wallpapers';

const thumbnail = (id: string): string => `/wallpapers/thumbnails/${id}.webp`;

/** Controls stay mounted during live adjustments, including native slider drags. */
export function mountWallpaperSettings(host: HTMLElement, controller: WallpaperController): () => void {
  host.classList.add('wallpaper-settings');
  host.innerHTML = `
    <div class="wallpaper-card">
    <figure class="wallpaper-settings-preview" aria-label="壁纸预览">
      <img class="wallpaper-preview-image" alt="" decoding="async">
      <div class="wallpaper-preview-scrim"></div>
      <div class="wallpaper-preview-workspace" aria-hidden="true">
        <div class="wallpaper-preview-sidebar"><i></i><i></i><i></i></div>
        <div class="wallpaper-preview-thread"><span>任务预览</span><div><i></i><i></i></div><div class="wallpaper-preview-composer">描述任务…<b>↑</b></div></div>
      </div>
      <figcaption><span class="wallpaper-preview-caption"></span><span class="wallpaper-preview-badge">实时预览</span></figcaption>
    </figure>
    <div class="wallpaper-adjustments">
    <div class="wallpaper-visibility-control">
      <div class="wallpaper-control-heading"><label for="wallpaper-visibility">壁纸可见度</label><output class="wallpaper-visibility-output" for="wallpaper-visibility"></output></div>
      <input id="wallpaper-visibility" class="wallpaper-range-slider wallpaper-visibility-slider" type="range" min="0" max="100" step="1" aria-describedby="wallpaper-visibility-endpoints">
      <div id="wallpaper-visibility-endpoints" class="wallpaper-range-endpoints"><span>纯色</span><span>壁纸</span></div>
    </div>
    <div class="wallpaper-blur-control">
      <div class="wallpaper-control-heading"><label for="wallpaper-blur">壁纸模糊度</label><output class="wallpaper-blur-output" for="wallpaper-blur"></output></div>
      <input id="wallpaper-blur" class="wallpaper-range-slider" type="range" min="0" max="24" step="1" aria-describedby="wallpaper-blur-endpoints">
      <div id="wallpaper-blur-endpoints" class="wallpaper-range-endpoints"><span>清晰</span><span>柔和</span></div>
    </div>
    <p class="wallpaper-accessibility-note" hidden>外观或辅助功能设置使工作区显示为纯色。壁纸选择已保存。</p>
    </div>
    </div>
    <section aria-labelledby="wallpaper-set-heading">
      <div class="wallpaper-section-heading"><h3 id="wallpaper-set-heading">壁纸套装</h3>${infoMark('每套壁纸每天切换三个场景：早晨、下午和夜晚。', 'About wallpaper sets')}<span class="sr-only">每套壁纸每天切换三个场景：早晨、下午和夜晚。</span></div>
      <div class="wallpaper-set-grid" role="group" aria-label="壁纸套装">
        <button type="button" class="wallpaper-set-card wallpaper-set-automatic" data-wallpaper-set="automatic" aria-label="每周自动轮换" aria-pressed="false"><span class="wallpaper-set-art">${icon('refresh')}<small>7 天 · 21 个场景</small></span><span class="wallpaper-set-label">自动<span class="wallpaper-selection-check">${icon('check')}</span></span></button>
        ${wallpaperSets.map(set => `<button type="button" class="wallpaper-set-card" data-wallpaper-set="${escape(set.id)}" aria-label="${escape(set.label)} 壁纸套装" aria-pressed="false"><span class="wallpaper-set-art"><img src="${thumbnail(`${set.id}-morning`)}" alt="" loading="lazy" decoding="async"></span><span class="wallpaper-set-label">${escape(set.label)}<span class="wallpaper-selection-check">${icon('check')}</span></span></button>`).join('')}
      </div>
    </section>
    <section aria-labelledby="wallpaper-default-heading">
      <div class="wallpaper-section-heading"><h3 id="wallpaper-default-heading">固定喜欢的壁纸</h3>${infoMark('选择一个每日使用的场景。', 'About a favorite wallpaper')}<span class="sr-only">选择一个每日使用的场景。</span><button type="button" class="wallpaper-resume" hidden>恢复轮换</button></div>
      <div class="wallpaper-period-grid" role="group" aria-label="默认壁纸">
        ${wallpaperPeriods.map(period => `<button type="button" class="wallpaper-period-card" data-wallpaper-period="${escape(period.id)}" aria-pressed="false"><span class="wallpaper-period-art"><img alt="" loading="lazy" decoding="async"><span class="wallpaper-default-badge">${icon('check')} 默认</span></span><span class="wallpaper-period-label">${escape(period.label)}<small>${period.id === 'morning' ? '6 am – noon' : period.id === 'afternoon' ? 'Noon – 6 pm' : '6 pm – 6 am'}</small></span></button>`).join('')}
      </div>
      <p class="wallpaper-schedule-description" role="status"></p>
    </section>`;

  const find = <T extends HTMLElement>(selector: string): T => host.querySelector<T>(selector)!;
  const preview = find<HTMLElement>('.wallpaper-settings-preview');
  const previewImage = find<HTMLImageElement>('.wallpaper-preview-image');
  const caption = find<HTMLElement>('.wallpaper-preview-caption');
  const slider = find<HTMLInputElement>('.wallpaper-visibility-slider');
  const output = find<HTMLOutputElement>('.wallpaper-visibility-output');
  const blurSlider = find<HTMLInputElement>('#wallpaper-blur');
  const blurOutput = find<HTMLOutputElement>('.wallpaper-blur-output');
  const accessibility = find<HTMLElement>('.wallpaper-accessibility-note');
  const resume = find<HTMLButtonElement>('.wallpaper-resume');
  const schedule = find<HTMLElement>('.wallpaper-schedule-description');
  const setButtons = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-wallpaper-set]'));
  const periodButtons = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-wallpaper-period]'));
  let disposed = false;

  function displaySet(preferences: WallpaperPreferences): string {
    if (preferences.pinned) return preferences.pinned.split('-')[0];
    return preferences.set === 'automatic' ? wallpaperAt().split('-')[0] : preferences.set;
  }

  function render(): void {
    if (disposed) return;
    const preferences = controller.preferences;
    const id = controller.currentId ?? wallpaperAt(new Date(), preferences);
    const [day, period] = id.split('-');
    const dayName = wallpaperSets.find(set => set.id === day)?.label ?? day;
    const visible = preferences.enabled && !controller.accessibilityOverride;
    const visibility = visible ? preferences.visibility : 0;
    const sliderVisibility = preferences.enabled ? preferences.visibility : 0;
    if (preview.dataset.wallpaper !== id) {
      preview.dataset.wallpaper = id;
      previewImage.src = thumbnail(id);
      previewImage.alt = `${dayName} ${period} 壁纸`;
    }
    preview.style.setProperty('--wallpaper-visibility', String(visibility / 100));
    preview.style.setProperty('--wallpaper-scrim-edge', String(1 - visibility / 100));
    preview.style.setProperty('--wallpaper-scrim-center', String((1 - visibility / 100) * (1 + .35 * visibility / 100)));
    // The small preview shows the same softness at its reduced scene scale.
    const previewBlur = Math.round(preferences.blur * .35 * 100) / 100;
    preview.style.setProperty('--wallpaper-filter', previewBlur ? `blur(${previewBlur}px)` : 'none');
    preview.style.setProperty('--wallpaper-bleed', `${previewBlur * 3}px`);
    preview.dataset.solid = String(visibility === 0);
    caption.textContent = visibility === 0 ? '纯色背景' : `${dayName} · ${wallpaperPeriods.find(item => item.id === period)?.label ?? period}`;
    if (slider.value !== String(sliderVisibility)) slider.value = String(sliderVisibility);
    slider.style.setProperty('--wallpaper-range-value', `${sliderVisibility}%`);
    slider.setAttribute('aria-valuetext', sliderVisibility === 0 ? '纯色背景，壁纸可见度 0%' : sliderVisibility === 100 ? '完整显示壁纸，可见度 100%' : `壁纸可见度 ${sliderVisibility}%`);
    output.value = `${sliderVisibility}%`;
    if (blurSlider.value !== String(preferences.blur)) blurSlider.value = String(preferences.blur);
    blurSlider.style.setProperty('--wallpaper-range-value', `${preferences.blur / 24 * 100}%`);
    blurSlider.setAttribute('aria-valuetext', preferences.blur ? `模糊 ${preferences.blur} 像素` : '关闭模糊，显示清晰壁纸');
    blurOutput.value = preferences.blur ? `${preferences.blur} px` : 'Off';
    accessibility.hidden = !controller.accessibilityOverride;
    for (const button of setButtons) button.setAttribute('aria-pressed', String(button.dataset.wallpaperSet === preferences.set));
    const shownSet = displaySet(preferences);
    const shownName = wallpaperSets.find(set => set.id === shownSet)?.label ?? shownSet;
    for (const button of periodButtons) {
      const time = button.dataset.wallpaperPeriod!;
      const scene = `${shownSet}-${time}`;
      button.setAttribute('aria-label', `将 ${shownName} ${time} 设为默认`);
      button.setAttribute('aria-pressed', String(preferences.pinned === scene));
      const image = button.querySelector<HTMLImageElement>('img')!;
      if (button.dataset.wallpaper !== scene) {
        button.dataset.wallpaper = scene;
        image.src = thumbnail(scene);
      }
    }
    resume.hidden = !preferences.pinned;
    const pinnedPeriod = preferences.pinned?.split('-')[1];
    const description = preferences.pinned ? `${shownName} ${pinnedPeriod} is your default. It stays until you change it.`
      : preferences.set === 'automatic' ? 'Follows the day of the week and your local time.'
      : `${shownName} scenes follow your local time, every day.`;
    if (schedule.textContent !== description) schedule.textContent = description;
  }

  function input(): void { controller.update({ visibility: Number(slider.value) }, false); }
  function blurInput(): void { controller.update({ blur: Number(blurSlider.value) }, false); }
  function commit(): void { controller.update({}, true); }
  function click(event: MouseEvent): void {
    const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button') : null;
    if (!target || !host.contains(target)) return;
    const set = target.dataset.wallpaperSet;
    const visible = { enabled: true, visibility: controller.preferences.visibility || 20 };
    if (set) controller.update({ ...visible, set: set as WallpaperPreferences['set'], pinned: null });
    else if (target.dataset.wallpaperPeriod) controller.update({ ...visible, pinned: target.dataset.wallpaper! });
    else if (target === resume) controller.update({ ...visible, pinned: null });
  }

  slider.addEventListener('input', input);
  slider.addEventListener('change', commit);
  blurSlider.addEventListener('input', blurInput);
  blurSlider.addEventListener('change', commit);
  host.addEventListener('click', click);
  const unsubscribe = controller.subscribe(render);
  render();
  return () => {
    if (disposed) return;
    disposed = true;
    unsubscribe();
    slider.removeEventListener('input', input);
    slider.removeEventListener('change', commit);
    blurSlider.removeEventListener('input', blurInput);
    blurSlider.removeEventListener('change', commit);
    host.removeEventListener('click', click);
    controller.update({}, true);
    host.querySelectorAll('img').forEach(image => image.removeAttribute('src'));
    host.replaceChildren();
  };
}
