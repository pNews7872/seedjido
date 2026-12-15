package com.seedjido.golemlab.mixin;

import com.seedjido.golemlab.RaidLab;

import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.raid.Raid;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(Raid.class)
public abstract class RaidMixin {
	@Shadow private int raidCooldownTicks;
	@Shadow private int groupsSpawned;

	/** Every search for a wave spawn position (8 tries during the countdown, 20 at spawn time). */
	@Inject(method = "findRandomSpawnPos", at = @At("RETURN"))
	private void golemlab$searched(ServerLevel level, int attempts, CallbackInfoReturnable<BlockPos> cir) {
		RaidLab.searched((Raid) (Object) this, level, raidCooldownTicks, groupsSpawned, attempts, cir.getReturnValue());
	}

	/** The position a wave actually spawns at. */
	@Inject(method = "spawnGroup", at = @At("HEAD"))
	private void golemlab$wave(ServerLevel level, BlockPos pos, CallbackInfo ci) {
		RaidLab.waveSpawned((Raid) (Object) this, level, groupsSpawned, pos);
	}

	@Inject(method = "spawnGroup", at = @At("RETURN"))
	private void golemlab$waveDone(ServerLevel level, BlockPos pos, CallbackInfo ci) {
		com.seedjido.golemlab.RaidStats.waveSpawned((Raid) (Object) this, level, groupsSpawned, pos);
	}
}
