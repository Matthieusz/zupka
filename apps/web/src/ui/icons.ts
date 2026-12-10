import * as stylex from "@stylexjs/stylex";
import type { Html } from "@effect/ui/html";
import { sx } from "../design/sx.ts";

export interface IconOptions {
  readonly size?: number | undefined;
  readonly strokeWidth?: number | undefined;
  readonly label?: string | undefined;
}

const styles = stylex.create({
  icon: {
    display: "inline-block",
    flexShrink: 0,
    verticalAlign: "middle",
  },
});

const renderIcon = <Msg>(
  h: Html.H<Msg>,
  paths: ReadonlyArray<string>,
  options: IconOptions = {},
) => {
  const size = String(options.size ?? 16);
  const strokeWidth = String(options.strokeWidth ?? 1.6);
  const label = options.label;

  return h.svg
    .pipe(sx(stylex.attrs(styles.icon)))
    .attrs({
      viewBox: "0 0 24 24",
      width: size,
      height: size,
      fill: "none",
      stroke: "currentColor",
      "stroke-width": strokeWidth,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": label === undefined ? "true" : undefined,
      role: label === undefined ? undefined : "img",
      "aria-label": label,
    })
    .children(paths.map((d) => h.path.attr("d", d)));
};

export const FolderIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(
    h,
    [
      "M3 7a2 2 0 0 1 2-2h4.4a2 2 0 0 1 1.6.8l1.2 1.6a2 2 0 0 0 1.6.8H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z",
    ],
    options,
  );

export const FileTextIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(
    h,
    [
      "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z",
      "M14 3v5h5",
      "M9 13h6",
      "M9 17h4",
    ],
    options,
  );

export const ImagesIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(
    h,
    [
      "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z",
      "M8.5 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z",
      "M21 15.5 16.5 11 9 18.5",
    ],
    options,
  );

export const ImagePlusIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(
    h,
    [
      "M13 5H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5",
      "M8.5 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z",
      "M19 15.5 15 11.5 8 18.5",
      "M18 3v6",
      "M15 6h6",
    ],
    options,
  );

export const LogInIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(
    h,
    ["M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4", "M10 17l5-5-5-5", "M15 12H3"],
    options,
  );

export const LogOutIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(h, ["M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4", "M16 17l5-5-5-5", "M21 12H9"], options);

export const ArrowLeftIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(h, ["M19 12H5", "M11 18l-6-6 6-6"], options);

export const SunIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(
    h,
    [
      "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
      "M12 2.5v2",
      "M12 19.5v2",
      "M4.93 4.93l1.41 1.41",
      "M17.66 17.66l1.41 1.41",
      "M2.5 12h2",
      "M19.5 12h2",
      "M4.93 19.07l1.41-1.41",
      "M17.66 6.34l1.41-1.41",
    ],
    options,
  );

export const MoonIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(h, ["M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11Z"], options);

export const MonitorIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(
    h,
    [
      "M4 5h16a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 17H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 5Z",
      "M8.5 20.5h7",
      "M12 17v3.5",
    ],
    options,
  );

export const SearchIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(h, ["M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z", "M20 20l-3.8-3.8"], options);

export const CloseIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(h, ["M18 6L6 18", "M6 6l12 12"], options);

export const CheckIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(h, ["M5 12.5l4.5 4.5L19 7.5"], options);

export const AlertCircleIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(h, ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M12 8v4.5", "M12 16h.01"], options);

export const InfoIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(h, ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M12 11.5v4.5", "M12 8h.01"], options);

export const PlusIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(h, ["M12 5v14", "M5 12h14"], options);

export const ChevronDownIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(h, ["M6 9l6 6 6-6"], options);

export const ChevronLeftIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(h, ["M15 6l-6 6 6 6"], options);

export const ChevronRightIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(h, ["M9 6l6 6-6 6"], options);

export const UploadIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(
    h,
    [
      "M12 15V4",
      "M7.5 8.5L12 4l4.5 4.5",
      "M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16",
    ],
    options,
  );

export const TrashIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(
    h,
    [
      "M4 7h16",
      "M9.5 4h5a1 1 0 0 1 1 1v2h-7V5a1 1 0 0 1 1-1Z",
      "M6.5 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5L17.5 7",
      "M10 11v6",
      "M14 11v6",
    ],
    options,
  );

export const EyeIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(
    h,
    [
      "M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5-9.5-6.5-9.5-6.5Z",
      "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
    ],
    options,
  );

export const CodeIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(h, ["M8.5 8L4 12l4.5 4", "M15.5 8L20 12l-4.5 4", "M13.5 5.5l-3 13"], options);

export const SaveIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(
    h,
    [
      "M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z",
      "M17 21v-8H7v8",
      "M7 3v5h8",
    ],
    options,
  );

export const ArrowUpRightIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(h, ["M7 17L17 7", "M8 7h9v9"], options);

export const EyeOffIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(
    h,
    [
      "M9.88 9.88a3 3 0 1 0 4.24 4.24",
      "M10.73 5.08A10.43 10.43 0 0 1 12 5c6 0 9.5 7 9.5 7a13.16 13.16 0 0 1-1.67 2.68",
      "M6.61 6.61A13.53 13.53 0 0 0 2.5 12s3.5 7 9.5 7a9.74 9.74 0 0 0 5.39-1.61",
      "M2 2l20 20",
    ],
    options,
  );

export const LayersIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(
    h,
    ["M12 3l9 4.5-9 4.5-9-4.5L12 3Z", "M3 12l9 4.5 9-4.5", "M3 16.5L12 21l9-4.5"],
    options,
  );

export const GlobeIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(
    h,
    [
      "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z",
      "M3 12h18",
      "M12 3a14 14 0 0 1 3.5 9 14 14 0 0 1-3.5 9 14 14 0 0 1-3.5-9A14 14 0 0 1 12 3Z",
    ],
    options,
  );

export const RefreshCwIcon = <Msg>(h: Html.H<Msg>, options?: IconOptions) =>
  renderIcon(
    h,
    [
      "M21 4v5h-5",
      "M3 20v-5h5",
      "M20.49 9A9 9 0 0 0 5.64 5.64L3 8",
      "M3.51 15a9 9 0 0 0 14.85 3.36L21 16",
    ],
    options,
  );
