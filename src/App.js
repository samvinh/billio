import GlobalStyles from "@mui/material/GlobalStyles";
import "./App.css";
import { Calculator } from "./container";
import { cssVariables } from "./themes/themes";

function App() {
  return (
    <div className="app">
      <GlobalStyles styles={{ ":root": cssVariables }} />
      <Calculator />
    </div>
  );
}

export default App;
