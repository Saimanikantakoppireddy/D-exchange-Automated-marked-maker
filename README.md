# DEX AMM Project

A simplified Decentralized Exchange (DEX) using the Automated Market Maker (AMM) model, similar to Uniswap V2. This implementation allows users to provide liquidity, earn trading fees, and swap between ERC-20 tokens.

## Overview

This DEX implements the constant product market maker model (x * y = k), where:
- Liquidity providers can add/remove liquidity and earn trading fees
- Traders can swap tokens against the liquidity pool
- A 0.3% fee is charged on each trade and distributed to liquidity providers

## Features

- Initial and subsequent liquidity provision
- Liquidity removal with proportional share calculation
- Token swaps using constant product formula (x * y = k)
- 0.3% trading fee for liquidity providers
- LP token minting and burning
- Reentrancy protection (OpenZeppelin ReentrancyGuard)
- Safe token transfers (OpenZeppelin SafeERC20)

## Architecture

### Contract Structure

```
contracts/
├── DEX.sol        # Main AMM contract with liquidity and swap logic
└── MockERC20.sol  # Test ERC-20 token for development
```

### Key Design Decisions

1. **Integrated LP Tracking**: LP tokens are tracked via `mapping(address => uint256) liquidity` rather than a separate ERC-20 contract for simplicity.

2. **Security First**: Uses OpenZeppelin's `ReentrancyGuard` and `SafeERC20` to prevent common attack vectors.

3. **Checks-Effects-Interactions Pattern**: State is updated before external calls to prevent reentrancy.

## Mathematical Implementation

### Constant Product Formula

The pool maintains the invariant `x * y = k` where:
- `x` = reserve of Token A
- `y` = reserve of Token B
- `k` = constant product (increases with fees)

```
Price of Token A = reserveB / reserveA
```

### Fee Calculation

A 0.3% fee is deducted from the input amount before calculating the output:

```solidity
amountInWithFee = amountIn * 997
numerator = amountInWithFee * reserveOut
denominator = (reserveIn * 1000) + amountInWithFee
amountOut = numerator / denominator
```

This ensures:
- 0.3% of each trade remains in the pool
- `k` increases after each trade, benefiting LPs
- No explicit fee distribution needed - fees grow the pool

### LP Token Minting

**First Liquidity Provider:**
```
liquidityMinted = sqrt(amountA * amountB)
```

**Subsequent Providers:**
```
liquidityMinted = min(
    (amountA * totalLiquidity) / reserveA,
    (amountB * totalLiquidity) / reserveB
)
```

### Liquidity Removal

```
amountA = (liquidityBurned * reserveA) / totalLiquidity
amountB = (liquidityBurned * reserveB) / totalLiquidity
```

## Setup Instructions

### Prerequisites

- Node.js 18+ (for local development)
- Docker and Docker Compose (optional)
- Git

### Installation

1. Clone the repository:
```bash
git clone https://github.com/Saimanikantakoppireddy/D-exchange-Automated-marked-maker.git
cd D-exchange
```

2. Install dependencies:
```bash
npm install
```

3. Compile contracts:
```bash
npm run compile
```

4. Run tests:
```bash
npm test
```

5. Deploy locally:
```bash
npm run deploy
```

## Running Tests Locally

```bash
npm install
npm run compile
npm test
npm run coverage
```

## Test Suite

The test suite includes 27 comprehensive test cases:

| Category | Tests |
|----------|-------|
| Liquidity Management | 8 tests |
| Token Swaps | 8 tests |
| Price Calculations | 3 tests |
| Fee Distribution | 2 tests |
| Edge Cases | 3 tests |
| Events | 3 tests |

## Contract Addresses

*Deployed to Local Hardhat Network:*

```
Token A: 0x5FbDB2315678afecb367f032d93F642f64180aa3
Token B: 0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512
DEX: 0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0
```

## Known Limitations

1. **No Slippage Protection**: Users cannot specify minimum output amounts. In production, add `minAmountOut` parameters.

2. **Single Pair**: This implementation supports only one token pair. Production AMMs support multiple pairs.

3. **No Oracle Integration**: Price feeds are not integrated. Large trades may experience significant slippage.

4. **Integer Division**: Solidity's integer division may cause small rounding errors in calculations.

5. **No Flash Swaps**: Flash loan functionality is not implemented.

## Security Considerations

### Implemented Protections

- **ReentrancyGuard**: All state-changing functions are protected against reentrancy attacks
- **SafeERC20**: Token transfers use OpenZeppelin's SafeERC20 for compatibility with non-standard tokens
- **Input Validation**: All functions validate inputs (non-zero amounts, sufficient balances)
- **Checks-Effects-Interactions**: State updates happen before external calls

### Potential Risks

- **Price Manipulation**: Large trades can significantly move prices. Use price oracles for critical applications.
- **Front-Running**: Transactions can be front-run by MEV bots. Consider using commit-reveal schemes.
- **Token Compatibility**: Some tokens have non-standard behavior (fee-on-transfer, rebasing). Test thoroughly.

## Development

### Project Structure

```
D-exchange/
├── contracts/
│   ├── DEX.sol          # Main DEX contract
│   └── MockERC20.sol    # Test token
├── scripts/
│   └── deploy.js        # Deployment script
├── test/
│   └── DEX.test.js      # Comprehensive test suite
├── Dockerfile           # Docker build configuration
├── docker-compose.yml   # Docker Compose setup
├── hardhat.config.js    # Hardhat configuration
└── package.json         # Node.js dependencies
```

### Commands

| Command | Description |
|---------|-------------|
| `npm run compile` | Compile smart contracts |
| `npm test` | Run test suite |
| `npm run coverage` | Generate coverage report |
| `npm run deploy` | Deploy contracts (configure network first) |

## Author

Sai Manikanta
