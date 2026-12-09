"use client";
import { useEffect, useRef } from "react";
import { Check, Image as ImageIcon, RefreshCw, SkipForward, X } from "lucide-react";
import {
  getRotateOption,
  NORDIC_SCENES,
  SCENE_ROTATE_OPTIONS,
  sceneImageUrl,
  type NordicScene,
  type SceneRotateInterval,
} from "../lib/scenes";

type Props = {
  activeScene: NordicScene;
  autoRotate: boolean;
  rotateInterval: SceneRotateInterval;
  onSelect: (id: string) => void;
  onToggleAutoRotate: (next?: boolean) => void;
  onChangeInterval: (next: SceneRotateInterval) => void;
  onNextScene: () => void;
  onClose: () => void;
};

export default function ScenePicker({
  activeScene,
  autoRotate,
  rotateInterval,
  onSelect,
  onToggleAutoRotate,
  onChangeInterval,
  onNextScene,
  onClose,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const activeOption = getRotateOption(rotateInterval);

  useEffect(() => {
    const node = dialogRef.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog scene-dialog"
      aria-labelledby="scene-picker-heading"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="sheet-handle" aria-hidden="true" />
      <header className="dialog-head sheet-head">
        <div>
          <h2 id="scene-picker-heading" className="inline-title">
            <ImageIcon size={18} />
            北欧实景背景
          </h2>
          <p className="dialog-sub">6 张北欧实景离线可用，可固定心仪画面或开启定时轮换</p>
        </div>
        <button type="button" className="icon-button" aria-label="关闭" onClick={onClose}>
          <X size={20} />
        </button>
      </header>

      <div className="sheet-body">
        <div className={`scene-rotate-panel${autoRotate ? " is-active" : ""}`}>
          <div className="scene-rotate-top">
            <span className="scene-auto-icon" aria-hidden="true">
              <RefreshCw size={16} />
            </span>
            <div className="scene-auto-copy">
              <strong id="scene-rotate-label">定时轮换背景</strong>
              <small>
                {autoRotate
                  ? `已开启 · ${activeOption.label}平滑切换 6 幅北欧风景（当前：${activeScene.name}）`
                  : "关闭中 · 当前固定显示所选背景，开启后按设定间隔自动切换"}
              </small>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoRotate}
              aria-labelledby="scene-rotate-label"
              className={`toggle-switch${autoRotate ? " is-on" : ""}`}
              onClick={() => onToggleAutoRotate()}
            >
              <span className="toggle-knob" aria-hidden="true" />
            </button>
          </div>

          {autoRotate && (
            <div className="scene-rotate-controls">
              <div className="scene-interval-group" role="group" aria-label="轮换间隔">
                {SCENE_ROTATE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`chip${rotateInterval === opt.value ? " is-picked" : ""}`}
                    aria-pressed={rotateInterval === opt.value}
                    onClick={() => onChangeInterval(opt.value)}
                  >
                    {opt.shortLabel}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="subtle-link scene-next-btn"
                onClick={onNextScene}
              >
                <SkipForward size={14} />
                立即换一张
              </button>
            </div>
          )}
        </div>

        <div className="scene-grid" role="group" aria-label="选择北欧背景图">
          {NORDIC_SCENES.map((scene) => {
            const isSelected = activeScene.id === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                className={`scene-card${isSelected ? " is-selected" : ""}`}
                aria-pressed={isSelected}
                onClick={() => onSelect(scene.id)}
              >
                <div className="scene-thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sceneImageUrl(scene)}
                    alt={`${scene.name} ${scene.location}`}
                    width={320}
                    height={200}
                    style={{ objectPosition: scene.objectPosition }}
                    decoding="async"
                  />
                  {isSelected && (
                    <span className="scene-thumb-badge" aria-label="当前使用">
                      <Check size={14} />
                    </span>
                  )}
                </div>
                <div className="scene-card-info">
                  <strong>{scene.name}</strong>
                  <small>{scene.photographer}</small>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <footer className="sheet-foot">
        <button type="button" className="primary small-btn" onClick={onClose}>
          完成
        </button>
      </footer>
    </dialog>
  );
}
