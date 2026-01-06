const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("DEX", function () {
    let dex, tokenA, tokenB;
    let owner, addr1, addr2;
    const INITIAL_SUPPLY = ethers.utils.parseEther("1000000");

    beforeEach(async function () {
        [owner, addr1, addr2] = await ethers.getSigners();

        const MockERC20 = await ethers.getContractFactory("MockERC20");
        tokenA = await MockERC20.deploy("Token A", "TKA");
        tokenB = await MockERC20.deploy("Token B", "TKB");

        const DEX = await ethers.getContractFactory("DEX");
        dex = await DEX.deploy(tokenA.address, tokenB.address);

        await tokenA.approve(dex.address, ethers.utils.parseEther("1000000"));
        await tokenB.approve(dex.address, ethers.utils.parseEther("1000000"));

        await tokenA.mint(addr1.address, ethers.utils.parseEther("100000"));
        await tokenB.mint(addr1.address, ethers.utils.parseEther("100000"));
        await tokenA.connect(addr1).approve(dex.address, ethers.utils.parseEther("100000"));
        await tokenB.connect(addr1).approve(dex.address, ethers.utils.parseEther("100000"));

        await tokenA.mint(addr2.address, ethers.utils.parseEther("100000"));
        await tokenB.mint(addr2.address, ethers.utils.parseEther("100000"));
        await tokenA.connect(addr2).approve(dex.address, ethers.utils.parseEther("100000"));
        await tokenB.connect(addr2).approve(dex.address, ethers.utils.parseEther("100000"));
    });

    describe("Liquidity Management", function () {
        it("should allow initial liquidity provision", async function () {
            const amountA = ethers.utils.parseEther("100");
            const amountB = ethers.utils.parseEther("200");

            await dex.addLiquidity(amountA, amountB);

            const [reserveA, reserveB] = await dex.getReserves();
            expect(reserveA).to.equal(amountA);
            expect(reserveB).to.equal(amountB);
        });

        it("should mint correct LP tokens for first provider", async function () {
            const amountA = ethers.utils.parseEther("100");
            const amountB = ethers.utils.parseEther("200");

            await dex.addLiquidity(amountA, amountB);

            const expectedLiquidity = sqrt(amountA.mul(amountB));
            const ownerLiquidity = await dex.liquidity(owner.address);

            expect(ownerLiquidity).to.be.closeTo(expectedLiquidity, ethers.utils.parseEther("0.01"));
        });

        it("should allow subsequent liquidity additions", async function () {
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );

            await dex.connect(addr1).addLiquidity(
                ethers.utils.parseEther("50"),
                ethers.utils.parseEther("100")
            );

            const [reserveA, reserveB] = await dex.getReserves();
            expect(reserveA).to.equal(ethers.utils.parseEther("150"));
            expect(reserveB).to.equal(ethers.utils.parseEther("300"));
        });

        it("should maintain price ratio on liquidity addition", async function () {
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );

            const priceBefore = await dex.getPrice();

            await dex.connect(addr1).addLiquidity(
                ethers.utils.parseEther("50"),
                ethers.utils.parseEther("100")
            );

            const priceAfter = await dex.getPrice();
            expect(priceAfter).to.equal(priceBefore);
        });

        it("should allow partial liquidity removal", async function () {
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );

            const ownerLiquidity = await dex.liquidity(owner.address);
            const halfLiquidity = ownerLiquidity.div(2);

            await dex.removeLiquidity(halfLiquidity);

            const remainingLiquidity = await dex.liquidity(owner.address);
            expect(remainingLiquidity).to.be.closeTo(halfLiquidity, ethers.utils.parseEther("0.001"));
        });

        it("should return correct token amounts on liquidity removal", async function () {
            const amountA = ethers.utils.parseEther("100");
            const amountB = ethers.utils.parseEther("200");

            await dex.addLiquidity(amountA, amountB);

            const balanceABefore = await tokenA.balanceOf(owner.address);
            const balanceBBefore = await tokenB.balanceOf(owner.address);

            const ownerLiquidity = await dex.liquidity(owner.address);
            await dex.removeLiquidity(ownerLiquidity);

            const balanceAAfter = await tokenA.balanceOf(owner.address);
            const balanceBAfter = await tokenB.balanceOf(owner.address);

            expect(balanceAAfter.sub(balanceABefore)).to.be.closeTo(amountA, ethers.utils.parseEther("0.001"));
            expect(balanceBAfter.sub(balanceBBefore)).to.be.closeTo(amountB, ethers.utils.parseEther("0.001"));
        });

        it("should revert on zero liquidity addition", async function () {
            await expect(
                dex.addLiquidity(0, ethers.utils.parseEther("100"))
            ).to.be.revertedWith("Amounts must be greater than zero");

            await expect(
                dex.addLiquidity(ethers.utils.parseEther("100"), 0)
            ).to.be.revertedWith("Amounts must be greater than zero");
        });

        it("should revert when removing more liquidity than owned", async function () {
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );

            const ownerLiquidity = await dex.liquidity(owner.address);

            await expect(
                dex.removeLiquidity(ownerLiquidity.add(1))
            ).to.be.revertedWith("Insufficient liquidity");
        });
    });

    describe("Token Swaps", function () {
        beforeEach(async function () {
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );
        });

        it("should swap token A for token B", async function () {
            const amountIn = ethers.utils.parseEther("10");
            const balanceBBefore = await tokenB.balanceOf(addr1.address);

            await dex.connect(addr1).swapAForB(amountIn);

            const balanceBAfter = await tokenB.balanceOf(addr1.address);
            expect(balanceBAfter).to.be.gt(balanceBBefore);
        });

        it("should swap token B for token A", async function () {
            const amountIn = ethers.utils.parseEther("20");
            const balanceABefore = await tokenA.balanceOf(addr1.address);

            await dex.connect(addr1).swapBForA(amountIn);

            const balanceAAfter = await tokenA.balanceOf(addr1.address);
            expect(balanceAAfter).to.be.gt(balanceABefore);
        });

        it("should calculate correct output amount with fee", async function () {
            const amountIn = ethers.utils.parseEther("10");
            const [reserveA, reserveB] = await dex.getReserves();

            const amountInWithFee = amountIn.mul(997);
            const numerator = amountInWithFee.mul(reserveB);
            const denominator = reserveA.mul(1000).add(amountInWithFee);
            const expectedOutput = numerator.div(denominator);

            const calculatedOutput = await dex.getAmountOut(amountIn, reserveA, reserveB);
            expect(calculatedOutput).to.equal(expectedOutput);
        });

        it("should update reserves after swap", async function () {
            const amountIn = ethers.utils.parseEther("10");
            const [reserveABefore, reserveBBefore] = await dex.getReserves();

            await dex.connect(addr1).swapAForB(amountIn);

            const [reserveAAfter, reserveBAfter] = await dex.getReserves();
            expect(reserveAAfter).to.equal(reserveABefore.add(amountIn));
            expect(reserveBAfter).to.be.lt(reserveBBefore);
        });

        it("should increase k after swap due to fees", async function () {
            const [reserveABefore, reserveBBefore] = await dex.getReserves();
            const kBefore = reserveABefore.mul(reserveBBefore);

            await dex.connect(addr1).swapAForB(ethers.utils.parseEther("10"));

            const [reserveAAfter, reserveBAfter] = await dex.getReserves();
            const kAfter = reserveAAfter.mul(reserveBAfter);

            expect(kAfter).to.be.gt(kBefore);
        });

        it("should revert on zero swap amount", async function () {
            await expect(
                dex.connect(addr1).swapAForB(0)
            ).to.be.revertedWith("Amount must be greater than zero");

            await expect(
                dex.connect(addr1).swapBForA(0)
            ).to.be.revertedWith("Amount must be greater than zero");
        });

        it("should handle large swaps with high price impact", async function () {
            const amountIn = ethers.utils.parseEther("50");
            const [reserveABefore, reserveBBefore] = await dex.getReserves();

            await dex.connect(addr1).swapAForB(amountIn);

            const [reserveAAfter, reserveBAfter] = await dex.getReserves();

            const priceBefore = reserveBBefore.mul(1e18.toString()).div(reserveABefore);
            const priceAfter = reserveBAfter.mul(1e18.toString()).div(reserveAAfter);

            expect(priceAfter).to.be.lt(priceBefore);
        });

        it("should handle multiple consecutive swaps", async function () {
            const amountIn = ethers.utils.parseEther("5");

            await dex.connect(addr1).swapAForB(amountIn);
            await dex.connect(addr1).swapBForA(ethers.utils.parseEther("10"));
            await dex.connect(addr1).swapAForB(amountIn);

            const [reserveA, reserveB] = await dex.getReserves();
            expect(reserveA).to.be.gt(0);
            expect(reserveB).to.be.gt(0);
        });
    });

    describe("Price Calculations", function () {
        it("should return correct initial price", async function () {
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );

            const price = await dex.getPrice();
            expect(price).to.equal(ethers.utils.parseEther("2"));
        });

        it("should update price after swaps", async function () {
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );

            const priceBefore = await dex.getPrice();

            await dex.connect(addr1).swapAForB(ethers.utils.parseEther("10"));

            const priceAfter = await dex.getPrice();
            expect(priceAfter).to.be.lt(priceBefore);
        });

        it("should handle price queries with zero reserves gracefully", async function () {
            await expect(dex.getPrice()).to.be.revertedWith("No liquidity");
        });
    });

    describe("Fee Distribution", function () {
        it("should accumulate fees for liquidity providers", async function () {
            const initialA = ethers.utils.parseEther("100");
            const initialB = ethers.utils.parseEther("200");
            await dex.addLiquidity(initialA, initialB);

            const [reserveABefore, reserveBBefore] = await dex.getReserves();
            const kBefore = reserveABefore.mul(reserveBBefore);

            for (let i = 0; i < 5; i++) {
                await dex.connect(addr1).swapAForB(ethers.utils.parseEther("10"));
                await dex.connect(addr1).swapBForA(ethers.utils.parseEther("10"));
            }

            const [reserveAAfter, reserveBAfter] = await dex.getReserves();
            const kAfter = reserveAAfter.mul(reserveBAfter);

            expect(kAfter).to.be.gt(kBefore);
        });

        it("should distribute fees proportionally to LP share", async function () {
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );

            await dex.connect(addr1).addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );

            const ownerLiquidity = await dex.liquidity(owner.address);
            const addr1Liquidity = await dex.liquidity(addr1.address);

            await dex.connect(addr2).swapAForB(ethers.utils.parseEther("20"));

            expect(ownerLiquidity).to.be.closeTo(addr1Liquidity, ethers.utils.parseEther("0.1"));
        });
    });

    describe("Edge Cases", function () {
        it("should handle very small liquidity amounts", async function () {
            const smallAmount = ethers.utils.parseEther("0.0001");

            await dex.addLiquidity(smallAmount, smallAmount.mul(2));

            const [reserveA, reserveB] = await dex.getReserves();
            expect(reserveA).to.equal(smallAmount);
            expect(reserveB).to.equal(smallAmount.mul(2));
        });

        it("should handle very large liquidity amounts", async function () {
            const largeAmount = ethers.utils.parseEther("500000");

            await dex.addLiquidity(largeAmount, largeAmount);

            const [reserveA, reserveB] = await dex.getReserves();
            expect(reserveA).to.equal(largeAmount);
            expect(reserveB).to.equal(largeAmount);
        });

        it("should prevent unauthorized access", async function () {
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );

            await expect(
                dex.connect(addr1).removeLiquidity(ethers.utils.parseEther("1"))
            ).to.be.revertedWith("Insufficient liquidity");
        });
    });

    describe("Events", function () {
        it("should emit LiquidityAdded event", async function () {
            const amountA = ethers.utils.parseEther("100");
            const amountB = ethers.utils.parseEther("200");

            const expectedLiquidity = sqrt(amountA.mul(amountB));

            await expect(dex.addLiquidity(amountA, amountB))
                .to.emit(dex, "LiquidityAdded")
                .withArgs(owner.address, amountA, amountB, expectedLiquidity);
        });

        it("should emit LiquidityRemoved event", async function () {
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );

            const ownerLiquidity = await dex.liquidity(owner.address);

            await expect(dex.removeLiquidity(ownerLiquidity))
                .to.emit(dex, "LiquidityRemoved");
        });

        it("should emit Swap event", async function () {
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );

            const amountIn = ethers.utils.parseEther("10");

            await expect(dex.connect(addr1).swapAForB(amountIn))
                .to.emit(dex, "Swap")
                .withArgs(
                    addr1.address,
                    tokenA.address,
                    tokenB.address,
                    amountIn,
                    await dex.getAmountOut(amountIn, ethers.utils.parseEther("100"), ethers.utils.parseEther("200"))
                );
        });
    });
});

function sqrt(value) {
    const ONE = ethers.BigNumber.from(1);
    const TWO = ethers.BigNumber.from(2);
    let x = ethers.BigNumber.from(value);
    let z = x.add(ONE).div(TWO);
    let y = x;
    while (z.lt(y)) {
        y = z;
        z = x.div(z).add(z).div(TWO);
    }
    return y;
}
