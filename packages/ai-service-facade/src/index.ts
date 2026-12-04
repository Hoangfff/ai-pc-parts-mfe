export type AgentActionType =
  | "ADD_TO_CART"
  | "COMPARE_PRODUCTS"
  | "CALCULATE_PSU"
  | "CONFIRM_CHECKOUT";

export interface AgentAction<T = unknown> {
  type: AgentActionType;
  payload: T;
}
