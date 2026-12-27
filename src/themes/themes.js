import { createTheme } from "@mui/material/styles";

// Every colour of the app, named by its role. Stylesheets use them as CSS
// variables. The PDF has its own, and is always light.
export const colors = {
  ink: "#12201a",
  inkSoft: "#3d4a43",
  page: "#eef2f0",
  surface: "#ffffff",
  edge: "#7d8a83",
  boxEdge: "#aab6b0",
  line: "#d3dbd7", // between parts of a card
  track: "#dfe7e3", // behind the split choices
  teal: "#2ed2bd",
  deep: "#1c3029",
  focus: "#0a5a4f",
  switchOn: "#0a7a6b",
  danger: "#9b1c1c",
  onDark: "#ffffff",
  onDarkSoft: "#d4e3dd",
  onDarkFaint: "#b4c7bf", // placeholder
  onDarkLine: "#6f8a80",
  onTeal: "#12201a",
  selected: "#1c3029", // the chosen segment or unit
  onSelected: "#ffffff",
  chip: "#1c3029",
  onChip: "#ffffff",
  thumb: "#ffffff", // of a switch
  disabled: "rgba(0, 0, 0, 0.12)", // MUI's own, for its filled button
  onDisabled: "rgba(0, 0, 0, 0.26)",
  progressTrack: "rgb(175, 237, 229)",
};

// What changes when the device is in dark mode
export const darkColors = {
  ink: "#f2f7f5",
  inkSoft: "#c2d3cc",
  page: "#0b120f",
  surface: "#1a2823",
  edge: "#7f998e",
  boxEdge: "#647f74",
  line: "#34493f",
  track: "#273a33",
  deep: "#1f3b31",
  focus: "#5fe0cf",
  switchOn: "#1b9a88",
  danger: "#ffaaa2",
  selected: "#2ed2bd",
  onSelected: "#0b1a15",
  chip: "#2c4d41",
  disabled: "#2b3d36",
  onDisabled: "#8ba298",
  progressTrack: "#34493f",
};

const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

const variables = (set) =>
  Object.fromEntries(
    Object.entries(set).map(([name, value]) => [`--${kebab(name)}`, value])
  );

// Follows the device, and changes with it
export const rootStyles = {
  ":root": variables(colors),
  "@media (prefers-color-scheme: dark)": { ":root": variables(darkColors) },
};

const theme = createTheme({
  palette: {
    primary: {
      main: colors.teal,
      contrastText: colors.ink,
    },
    text: {
      primary: colors.ink,
      secondary: colors.inkSoft,
    },
  },
  typography: {
    fontFamily: 'Roboto, -apple-system, "Helvetica Neue", Arial, sans-serif',
  },
});

export default theme;
