export class App {}
export class View {
  getViewType() { return "pdf"; }
}
export class Notice {}
export class TFile {}
export class Modal {
  app: any;
  constructor(app: any) { this.app = app; }
  open() {}
  close() {}
}
export class PluginSettingTab {
  app: any;
  plugin: any;
  containerEl: HTMLElement;
  constructor(app: any, plugin: any) {
    this.app = app;
    this.plugin = plugin;
    this.containerEl = document.createElement("div");
  }
  display() {}
}
export class Setting {
  constructor(public containerEl: HTMLElement) {}
  setName(name: string) { return this; }
  setDesc(desc: string) { return this; }
  addToggle(cb: any) { return this; }
  addDropdown(cb: any) { return this; }
  addText(cb: any) { return this; }
  addColorPicker(cb: any) { return this; }
}
export class ItemView {
  containerEl: HTMLElement;
  app: any;
  constructor(public leaf: any) {
    this.containerEl = document.createElement("div");
    this.app = {};
  }
}
