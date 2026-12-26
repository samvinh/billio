import React from "react";
import Button from "@mui/material/Button";

// An on/off button. Pressed is teal with a darker border.
const ChoiceButton = ({ pressed, children, ...props }) => {
  const look = {
    border: "2px solid",
    borderColor: pressed ? "#0b5c52" : "#c4c4c4",
    backgroundColor: pressed ? "primary.main" : "transparent",
  };

  return (
    <Button
      variant="outlined"
      color="neutral"
      aria-pressed={pressed}
      sx={{
        ...look,
        "&:hover": look, // no hover colour left behind after a tap
        "&.Mui-focusVisible": {
          outline: "2px solid #0b5c52",
          outlineOffset: 2,
        },
        color: "rgba(0, 0, 0, 0.87)",
        minHeight: 44,
        maxWidth: "100%",
        textTransform: "none",
        lineHeight: 1.3,
        overflowWrap: "anywhere",
      }}
      {...props}
    >
      {children}
    </Button>
  );
};

export default ChoiceButton;
