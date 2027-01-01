# How RiSplit works

GitHub renders the diagrams below automatically.

## 1. User flow

```mermaid
flowchart TD
    A["Sign up or log in"] --> B["Create a group and<br/>add members by email"]
    B --> C["Add an expense<br/>(what, amount, who paid, who shares)"]
    C --> D["App recalculates balances"]
    D --> E["Balances:<br/>who gets back, who owes"]
    D --> F["Settle up:<br/>minimum payments needed"]
    F --> G{"Pick an action"}
    G -->|"Pay with UPI"| H["Opens UPI app with<br/>amount and receiver filled in"]
    G -->|"Share on WhatsApp"| I["Sends the payment summary<br/>to the group"]
    G -->|"Mark as paid"| J["Payment recorded"]
    H --> J
    J --> D
    C -->|"Add more expenses"| C
```

## 2. Settle-up logic (minimum payments)

```mermaid
flowchart TD
    A["All expenses and recorded payments"] --> B["Work in paise<br/>to avoid decimal errors"]
    B --> C["For each expense:<br/>payer gets +amount,<br/>each sharer gets -their share"]
    C --> D["Net balance per person"]
    D --> E{"Balance"}
    E -->|"Positive"| F["Creditors<br/>(should receive)"]
    E -->|"Negative"| G["Debtors<br/>(should pay)"]
    E -->|"Zero"| H["Already settled"]
    F --> Z["Split into as many<br/>zero-sum circles as possible"]
    G --> Z
    Z --> I["In each circle, pick biggest<br/>debtor and biggest creditor"]
    I --> J["Debtor pays creditor<br/>the smaller of the two amounts"]
    J --> K{"Anyone still<br/>owing or owed?"}
    K -->|"Yes"| I
    K -->|"No"| L["Done: fewest payments<br/>to clear the group"]
```

## 3. Architecture

```mermaid
flowchart LR
    U["User's browser<br/>HTML + CSS + JavaScript"] -->|"HTTPS + JWT"| API["Node.js + Express API<br/>on Render"]
    API -->|"SQL queries"| DB[("MySQL database<br/>users, groups, expenses,<br/>splits, settlements")]
    U --> UPI["UPI deep link"]
    U --> WA["WhatsApp share link"]
```

## Example

Aman paid ₹2,450 for groceries, Riya paid ₹799 for Wi-Fi, and so on. Instead of everyone paying everyone, RiSplit works out each person's net balance and clears the group in a few payments.
