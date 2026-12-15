import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, HashRouter } from "react-router-dom";
import App from "./App";
import "./style.css";
const Router = document.getElementById("edition") ? HashRouter : BrowserRouter;
createRoot(document.getElementById("root")!).render(
  <Router>
    <App />
  </Router>,
);
