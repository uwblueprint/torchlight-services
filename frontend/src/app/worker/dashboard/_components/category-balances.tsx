import { Card } from "@/components/card";
import { tableStyles as t } from "@/components/table-styles";
import type { CategoryBalance } from "@/lib/api/types";
import { formatMoney, isNegative } from "@/lib/money";

export function CategoryBalances({ rows }: { rows: CategoryBalance[] }) {
  return (
    <Card title="Category balances" description="Remaining can go below zero when spending passes the allocation.">
      <div className={t.scroll}>
        <table className={`${t.table} min-w-[720px]`}>
          <thead className={t.head}>
            <tr>
              <th scope="col" className={t.headCell}>Category</th>
              <th scope="col" className={`${t.headCell} ${t.numeric}`}>Allocated</th>
              <th scope="col" className={`${t.headCell} ${t.numeric}`}>Projected</th>
              <th scope="col" className={`${t.headCell} ${t.numeric}`}>Spent</th>
              <th scope="col" className={`${t.headCell} ${t.numeric}`}>Remaining</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const over = isNegative(row.remaining_amount);
              return (
                <tr key={row.category_id} className={t.row}>
                  <th scope="row" className={`${t.cell} max-w-md font-normal`}>
                    <span className="block">{row.category_name}</span>
                    <span className="text-xs text-text-secondary">{row.category_code}</span>
                  </th>
                  <td className={`${t.cell} ${t.numeric}`}>{formatMoney(row.allocated_amount)}</td>
                  <td className={`${t.cell} ${t.numeric}`}>{formatMoney(row.projected_amount)}</td>
                  <td className={`${t.cell} ${t.numeric}`}>{formatMoney(row.spent_amount)}</td>
                  <td className={`${t.cell} ${t.numeric} ${over ? "font-medium text-status-danger-text" : ""}`}>
                    {formatMoney(row.remaining_amount)}
                    {over && <span className="block text-xs">Over allocation</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
