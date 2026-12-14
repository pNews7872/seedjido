package com.seedjido.golemlab.mixin;

import java.util.Optional;

import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.seedjido.golemlab.Recorder;

import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.util.SpawnUtil;
import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.npc.villager.Villager;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Villager.class)
public abstract class VillagerMixin {
	@Inject(method = "customServerAiStep", at = @At("HEAD"))
	private void golemlab$aiHead(ServerLevel level, CallbackInfo ci) {
		Recorder.villagerPre((Villager) (Object) this, level);
	}

	@Inject(method = "customServerAiStep", at = @At("TAIL"))
	private void golemlab$aiTail(ServerLevel level, CallbackInfo ci) {
		Recorder.villagerPost((Villager) (Object) this, level);
	}

	@Inject(method = "spawnGolemIfNeeded", at = @At("HEAD"))
	private void golemlab$attemptHead(ServerLevel level, long gameTime, int min, CallbackInfo ci) {
		Recorder.attemptBegin((Villager) (Object) this, level, gameTime, min);
	}

	@WrapOperation(method = "spawnGolemIfNeeded", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/util/SpawnUtil;trySpawnMob(Lnet/minecraft/world/entity/EntityType;Lnet/minecraft/world/entity/EntitySpawnReason;Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/core/BlockPos;IIILnet/minecraft/util/SpawnUtil$Strategy;Z)Ljava/util/Optional;"))
	private Optional<?> golemlab$wrapSpawn(EntityType<?> type, EntitySpawnReason reason, ServerLevel level, BlockPos pos, int tries, int xz, int y,
			SpawnUtil.Strategy strategy, boolean b, Operation<Optional<?>> original) {
		Recorder.spawnTryBegin();
		Optional<?> res = original.call(type, reason, level, pos, tries, xz, y, strategy, b);
		Recorder.spawnTryEnd((Villager) (Object) this, res);
		return res;
	}

	@Inject(method = "spawnGolemIfNeeded", at = @At("RETURN"))
	private void golemlab$attemptEnd(ServerLevel level, long gameTime, int min, CallbackInfo ci) {
		Recorder.attemptEnd((Villager) (Object) this);
	}
}
