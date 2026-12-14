package com.seedjido.golemlab.mixin;

import com.seedjido.golemlab.Recorder;

import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.util.SpawnUtil;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(SpawnUtil.class)
public abstract class SpawnUtilMixin {
	@Inject(method = "moveToPossibleSpawnPosition", at = @At("RETURN"))
	private static void golemlab$position(ServerLevel level, int yRange, BlockPos.MutableBlockPos pos, SpawnUtil.Strategy strategy,
			CallbackInfoReturnable<Boolean> cir) {
		Recorder.spawnPosChecked(cir.getReturnValueZ());
	}
}
