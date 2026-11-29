/**
 * 由 `pnpm gen:state` 从 WebGAL 引擎源码生成，**请勿手改**。
 * 改类型请改引擎，或在 scripts/generateEngineDts.ts 里调整规则后重新生成。
 * 引擎：WebGAL @ 257ae706
 */
/**
 * 游戏内变量
 * @interface IGameVar
 */
export interface IGameVar {
  [propName: string]: string | boolean | number | Array<string | boolean | number>;
}

/**
 * 单个选项
 * @interface IChooseItem
 */
export interface IChooseItem {
  key: string; // 选项名称
  targetScene: string; // 选项target
  isSubScene: boolean; // 是否是子场景调用
}

export type ITransform = Transform;

/**
 * 基本效果接口
 * @interface IEffect
 */
export interface IEffect {
  target: string; // 作用目标
  transform?: ITransform; // 变换
}

export interface IStageAnimationSetting {
  target: string;
  enterAnimationName?: string;
  exitAnimationName?: string;
  enterDuration?: number;
  exitDuration?: number;
  enterAnimationIgnoreDefault?: boolean;
  exitAnimationIgnoreDefault?: boolean;
}

export type IFigurePosition = (typeof FIGURE_POSITIONS)[number];

export interface IFreeFigure {
  basePosition: IFigurePosition;
  name: string;
  key: string;
}

export interface ICharacterFigure {
  key: string;
  name: string;
  basePosition: IFigurePosition;
  preset?: string;
  components?: string[];
}

export interface IFigureAssociatedAnimation {
  mouthAnimation: IMouthAnimationFile;
  blinkAnimation: IEyesAnimationFile;
  targetId: string;
  animationFlag: string;
}

export interface IMouthAnimationFile {
  open: string;
  close: string;
  halfOpen: string;
}

export interface IEyesAnimationFile {
  open: string;
  close: string;
}

/**
 * 启动演出接口
 * @interface IRunPerform
 */
export interface IRunPerform {
  id: string;
  isHoldOn: boolean; // 演出类型
  script: ISentence; // 演出脚本
}

export interface ILive2DMotion {
  target: string;
  motion: string;
  skin?: string;
  overrideBounds?: [number, number, number, number];
}

export interface ILive2DExpression {
  target: string;
  expression: string;
}

export interface ILive2DBlink {
  target: string;
  blink: BlinkParam;
}

export interface ILive2DFocus {
  target: string;
  focus: FocusParam;
}

export interface IFigureMetadata {
  zIndex?: number;
  blendMode?: string;
}

type figureMetaData = Record<string, IFigureMetadata>;

/**
 * @interface IStageState 游戏舞台数据接口
 */
export interface IStageState {
  oldBgName: string; // 旧背景的文件路径
  bgName: string; // 背景文件地址（相对或绝对）
  figName: string; // 立绘_中 文件地址（相对或绝对）
  figNameLeft: string; // 立绘_左 文件地址（相对或绝对）
  figNameRight: string; // 立绘_右 文件地址（相对或绝对）
  figNameLeft13: string; // 立绘_左 1/3 文件地址（相对或绝对）
  figNameRight13: string; // 立绘_右 1/3 文件地址（相对或绝对）
  figNameLeft14: string; // 立绘_左 1/4 文件地址（相对或绝对）
  figNameRight14: string; // 立绘_右 1/4 文件地址（相对或绝对）
  // 自由立绘
  freeFigure: Array<IFreeFigure>;
  characterFigures: Array<ICharacterFigure>;
  figureAssociatedAnimation: Array<IFigureAssociatedAnimation>;
  isRead: boolean; // 是否已读
  showText: string; // 文字
  showTextSize: number; // 文字
  showName: string; // 人物名
  command: string; // 语句指令
  choose: Array<IChooseItem>; // 选项列表
  vocal: string; // 语音 文件地址（相对或绝对）
  playVocal: string; // 真实播放语音
  vocalVolume: number; // 语音 音量调整（0 - 100）
  bgm: {
    // 背景音乐
    src: string; // 背景音乐 文件地址（相对或绝对）
    enter: number; // 背景音乐 淡入或淡出的毫秒数
    volume: number; // 背景音乐 音量调整（0 - 100）
  };
  uiSe: string; // 用户界面音效 文件地址（相对或绝对）
  miniAvatar: string; // 小头像 文件地址（相对或绝对）
  GameVar: IGameVar; // 游戏内变量
  effects: Array<IEffect>; // 应用的变换
  animationSettings: Array<IStageAnimationSetting>;
  bgTransform: string;
  bgFilter: string;
  PerformList: Array<IRunPerform>; // 要启动的演出列表
  currentDialogKey: string; // 当前对话的key
  live2dMotion: ILive2DMotion[];
  live2dExpression: ILive2DExpression[];
  live2dBlink: ILive2DBlink[];
  live2dFocus: ILive2DFocus[];
  // 当前演出的延迟，用于做对话插演出！
  // currentPerformDelay:number
  currentConcatDialogPrev: string;
  currentDialogSegments?: string[]; // 按 say 语句保存原文分段，避免 concat 重新合并旧节点；旧存档可能缺省
  isDialogNotend?: boolean; // notend 的渐显在本句排列结束前完成；旧存档缺省为普通渐显
  // 测试：电影叙事
  enableFilm: string;
  isDisableTextbox: boolean;
  replacedUIlable: Record<string, string>;
  figureMetaData: figureMetaData;
}

export enum commandType {
  say, // 对话
  changeBg, // 更改背景
  changeFigure, // 更改立绘
  bgm, // 更改背景音乐
  video, // 播放视频
  pixi, // pixi演出
  pixiInit, // pixi初始化
  intro, // 黑屏文字演示
  miniAvatar, // 小头像
  changeScene, // 切换场景
  choose, // 分支选择
  end, // 结束游戏
  setComplexAnimation, // 动画演出
  setFilter, // 设置效果
  label, // 标签
  jumpLabel, // 跳转标签
  chooseLabel, // 选择标签
  setVar, // 设置变量
  if, // 条件跳转
  callScene, // 调用场景
  showVars,
  unlockCg,
  unlockBgm,
  filmMode,
  setTextbox,
  setAnimation,
  playEffect,
  setTempAnimation,
  comment,
  setTransform,
  setTransition,
  getUserInput,
  applyStyle,
  wait,
  callSteam, // 调用Steam功能
  return, // 从被调用的场景返回
  changeFigureDiff, // 切换等尺寸静态立绘差分；追加以保持旧指令编号
  character, // 管理静态组合角色
}

/**
 * 单个参数接口
 * @interface arg
 */
export interface arg {
  key: string; // 参数键
  value: string | boolean | number; // 参数值
}

/**
 * 资源接口
 * @interface IAsset
 */
export interface IAsset {
  name: string; // 资源名称
  type: fileType; // 资源类型
  url: string; // 资源url
  lineNumber: number; // 触发资源语句的行号
}

/**
 * 单条语句接口
 * @interface ISentence
 */
export interface ISentence {
  command: commandType; // 语句类型
  commandRaw: string; // 命令的原始内容，方便调试
  content: string; // 语句内容
  args: Array<arg>; // 参数列表
  sentenceAssets: Array<IAsset>; // 语句携带的资源列表
  subScene: Array<string>; // 语句包含子场景列表
  inlineComment: string; // 行内注释
  /** 本条是多行语句被折叠掉的续行占位，仅用于补齐行数，不是一条可停靠的语句 */
  isLineBreakHolder: boolean;
}

/** 眨眼参数，毫秒 */
export interface BlinkParam {
  blinkInterval: number; // 眨眼间隔
  blinkIntervalRandom: number; // 眨眼间隔随机范围
  closingDuration: number; // 闭眼
  closedDuration: number; // 保持闭眼
  openingDuration: number; // 睁眼
}

export interface FocusParam {
  x: number; // 焦点X位置
  y: number; // 焦点Y位置
  instant: boolean; // 是否瞬间切换焦点
}

/**
 * @file 资源的引入可能是绝对链接，也可能是文件名，必须做必要的处理。
 */

/**
 * 内置资源类型的枚举
 */
export enum fileType {
  background,
  bgm,
  figure,
  scene,
  tex,
  vocal,
  video,
}

/*
  Import your translation configs here;
  example:
  import myLang from '@/translations/filename of your config file';
*/

export enum language {
  zhCn,
  en,
  jp,
  fr,
  de,
  zhTw,
  ptBr,
  ko,
}

export enum textSize {
  small,
  medium,
  large,
}

export enum voiceOption {
  yes,
  no,
}

export enum fullScreenOption {
  on,
  off,
}

/**
 * @interface IOptionData 用户设置数据接口
 */
export interface IOptionData {
  volumeMain: number; // 主音量
  textSpeed: number; // 文字速度
  autoSpeed: number; // 自动播放速度
  textSize: textSize;
  vocalVolume: number; // 语音音量
  bgmVolume: number; // 背景音乐音量
  seVolume: number; // 音效音量
  uiSeVolume: number; // 用户界面音效音量
  slPage: number; // 存读档界面所在页面
  textboxFont: number;
  textboxOpacity: number;
  language: language;
  voiceInterruption: voiceOption; // 是否中断语音
  fullScreen: fullScreenOption;
  skipAll: boolean; // 快进已读/快进全文
}

export interface IAppreciationAsset {
  name: string;
  url: string;
  series: string;
  order?: number;
}

export interface IAppreciation {
  bgm: Array<IAppreciationAsset>;
  cg: Array<IAppreciationAsset>;
}

/**
 * @interface IUserData 用户数据接口
 */
export interface IUserData {
  scriptManagedGlobalVar: string[];
  globalGameVar: IGameVar; // 不跟随存档的全局变量
  optionData: IOptionData; // 用户设置选项数据
  appreciationData: IAppreciation;
  gameConfigInit: IGameVar;
  readHistory: Record<string, string>;
}

export interface Point2D {
  x?: number;
  y?: number;
}

export interface Transform {
  position?: Point2D;
  scale?: Point2D;
  rotation?: number;

  alpha?: number;
  blur?: number;

  brightness?: number;
  contrast?: number;
  saturation?: number;
  gamma?: number;
  colorRed?: number;
  colorGreen?: number;
  colorBlue?: number;

  bloom?: number;
  bloomBrightness?: number;
  bloomBlur?: number;
  bloomThreshold?: number;

  bevel?: number;
  bevelThickness?: number;
  bevelRotation?: number;
  bevelSoftness?: number;
  bevelRed?: number;
  bevelGreen?: number;
  bevelBlue?: number;

  oldFilm?: number;
  dotFilm?: number;
  reflectionFilm?: number;
  glitchFilm?: number;
  rgbFilm?: number;
  godrayFilm?: number;

  shockwaveFilter?: number;
  radiusAlphaFilter?: number;
}
