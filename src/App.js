import GlobalStyles from "@mui/material/GlobalStyles";
import "./App.css";
import { Calculator } from "./container";
import { rootStyles } from "./themes/themes";

const App = () => (
  <div className="app">
    <GlobalStyles styles={rootStyles} />
    <Calculator />
  </div>
);

export default App;
