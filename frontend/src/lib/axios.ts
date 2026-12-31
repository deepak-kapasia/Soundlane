import axios from "axios";
import { assetBase, isPages } from "./config";
export const axiosInstance = axios.create({ baseURL: isPages ? assetBase : "/api", timeout: 15000 });
